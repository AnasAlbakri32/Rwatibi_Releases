// ============================================================
// مولّد رمز QR — تطبيق ذاتي الاكتفاء بدون أي مكتبات خارجية أو اتصال إنترنت
// مبني ومُختبر وفق معيار ISO/IEC 18004 (وضع البايت byte mode، المستويات L/M/Q/H، النسخ 1-15)
// ============================================================
const QR = (function(){
  // ---- جداول GF(256) لتصحيح الأخطاء Reed-Solomon ----
  const EXP = new Array(512).fill(0);
  const LOG = new Array(256).fill(0);
  (function(){
    let x = 1;
    for(let i=0;i<255;i++){
      EXP[i] = x; LOG[x] = i;
      x <<= 1;
      if(x & 0x100) x ^= 0x11D;
    }
    for(let i=255;i<512;i++) EXP[i] = EXP[i-255];
  })();
  function gfMul(a,b){ if(a===0||b===0) return 0; return EXP[LOG[a]+LOG[b]]; }

  function rsGeneratorPoly(degree){
    let coeff = [1];
    for(let i=0;i<degree;i++){
      const nc = new Array(coeff.length+1).fill(0);
      for(let j=0;j<coeff.length;j++){
        nc[j] ^= coeff[j];
        nc[j+1] ^= gfMul(coeff[j], EXP[i]);
      }
      coeff = nc;
    }
    return coeff;
  }
  function rsEncode(data, ecLen){
    const gen = rsGeneratorPoly(ecLen);
    const res = data.slice();
    for(let i=0;i<ecLen;i++) res.push(0);
    for(let i=0;i<data.length;i++){
      const coef = res[i];
      if(coef !== 0){
        for(let j=0;j<gen.length;j++) res[i+j] ^= gfMul(gen[j], coef);
      }
    }
    return res.slice(data.length);
  }

  // ---- جداول سعة النسخ (وضع البايت) [total,ecPerBlock,b1,dc1,b2,dc2] ----
  const VERSION_TABLE = {
    1:{L:[19,7,1,19,0,0],M:[16,10,1,16,0,0],Q:[13,13,1,13,0,0],H:[9,17,1,9,0,0]},
    2:{L:[34,10,1,34,0,0],M:[28,16,1,28,0,0],Q:[22,22,1,22,0,0],H:[16,28,1,16,0,0]},
    3:{L:[55,15,1,55,0,0],M:[44,26,1,44,0,0],Q:[34,18,2,17,0,0],H:[26,22,2,13,0,0]},
    4:{L:[80,20,1,80,0,0],M:[64,18,2,32,0,0],Q:[48,26,2,24,0,0],H:[36,16,4,9,0,0]},
    5:{L:[108,26,1,108,0,0],M:[86,24,2,43,0,0],Q:[62,18,2,15,2,16],H:[46,22,2,11,2,12]},
    6:{L:[136,18,2,68,0,0],M:[108,16,4,27,0,0],Q:[76,24,4,19,0,0],H:[60,28,4,15,0,0]},
    7:{L:[156,20,2,78,0,0],M:[124,18,4,31,0,0],Q:[88,18,2,14,4,15],H:[66,26,4,13,1,14]},
    8:{L:[194,24,2,97,0,0],M:[154,22,2,38,2,39],Q:[110,22,4,18,2,19],H:[86,26,4,14,2,15]},
    9:{L:[232,30,2,116,0,0],M:[182,22,3,36,2,37],Q:[132,20,4,16,4,17],H:[100,24,4,12,4,13]},
    10:{L:[274,18,2,68,2,69],M:[216,26,4,43,1,44],Q:[154,24,6,19,2,20],H:[122,28,6,15,2,16]},
    11:{L:[324,20,4,81,0,0],M:[254,30,1,50,4,51],Q:[180,28,4,22,4,23],H:[140,24,3,12,8,13]},
    12:{L:[370,24,2,92,2,93],M:[290,22,6,36,2,37],Q:[206,26,4,20,6,21],H:[158,28,7,14,4,15]},
    13:{L:[428,26,4,107,0,0],M:[334,22,8,37,1,38],Q:[244,24,8,20,4,21],H:[180,22,12,11,4,12]},
    14:{L:[461,30,3,115,1,116],M:[365,24,4,40,5,41],Q:[261,20,11,16,5,17],H:[197,24,11,12,5,13]},
    15:{L:[523,22,5,87,1,88],M:[415,24,5,41,5,42],Q:[295,30,5,24,7,25],H:[223,24,11,12,7,13]},
  };
  const ALIGNMENT_COORDS = {
    1:[],2:[6,18],3:[6,22],4:[6,26],5:[6,30],6:[6,34],7:[6,22,38],8:[6,24,42],9:[6,26,46],10:[6,28,50],
    11:[6,30,54],12:[6,32,58],13:[6,34,62],14:[6,26,46,66],15:[6,26,48,70],
  };
  const FORMAT_GEN = 0x537, FORMAT_MASK = 0x5412, VERSION_GEN = 0x1F25;
  const EC_LEVEL_BITS = {L:1,M:0,Q:3,H:2};

  function bchFormatInfo(data5){
    let val = data5 << 10;
    let msb = 32 - Math.clz32(val) - 1;
    while(msb >= 10){
      val ^= FORMAT_GEN << (msb - 10);
      msb = val === 0 ? -1 : (32 - Math.clz32(val) - 1);
    }
    return ((data5 << 10) | val) ^ FORMAT_MASK;
  }
  function bchVersionInfo(version){
    let val = version << 12;
    let msb = 32 - Math.clz32(val) - 1;
    while(msb >= 12){
      val ^= VERSION_GEN << (msb - 12);
      msb = val === 0 ? -1 : (32 - Math.clz32(val) - 1);
    }
    return (version << 12) | val;
  }

  function utf8Bytes(str){
    return Array.from(new TextEncoder().encode(str));
  }

  function encodeByteMode(dataBytes, version){
    const bits = [];
    const push = (val, n) => { for(let i=n-1;i>=0;i--) bits.push((val>>i)&1); };
    push(0b0100, 4);
    push(dataBytes.length, version <= 9 ? 8 : 16);
    for(const b of dataBytes) push(b, 8);
    return bits;
  }

  function selectVersionAndEc(dataLen, ecLevel){
    for(let v=1; v<=15; v++){
      const [,,b1,dc1,b2,dc2] = VERSION_TABLE[v][ecLevel];
      const capacityBytes = b1*dc1 + b2*dc2;
      const overheadBits = 4 + (v<=9?8:16);
      const usableBits = capacityBytes*8 - overheadBits;
      if(dataLen*8 <= usableBits) return v;
    }
    throw new Error('data too large for QR (max supported version 15)');
  }

  function buildCodewords(dataBytes, version, ecLevel){
    const [,ecPerBlock,b1,dc1,b2,dc2] = VERSION_TABLE[version][ecLevel];
    let bits = encodeByteMode(dataBytes, version);
    const capacityBits = (b1*dc1 + b2*dc2) * 8;
    const term = Math.min(4, capacityBits - bits.length);
    for(let i=0;i<term;i++) bits.push(0);
    while(bits.length % 8 !== 0) bits.push(0);
    let cw = [];
    for(let i=0;i<bits.length;i+=8){
      let byte = 0;
      for(let j=0;j<8;j++) byte = (byte<<1) | bits[i+j];
      cw.push(byte);
    }
    const padBytes = [0xEC, 0x11];
    let pi = 0;
    while(cw.length < b1*dc1 + b2*dc2){ cw.push(padBytes[pi%2]); pi++; }
    const blocks = [];
    let idx = 0;
    for(let i=0;i<b1;i++){ blocks.push(cw.slice(idx, idx+dc1)); idx += dc1; }
    for(let i=0;i<b2;i++){ blocks.push(cw.slice(idx, idx+dc2)); idx += dc2; }
    const ecBlocks = blocks.map(blk => rsEncode(blk, ecPerBlock));
    const result = [];
    const maxLen = Math.max(...blocks.map(b=>b.length));
    for(let i=0;i<maxLen;i++) for(const blk of blocks) if(i<blk.length) result.push(blk[i]);
    for(let i=0;i<ecPerBlock;i++) for(const blk of ecBlocks) result.push(blk[i]);
    return result;
  }

  function codewordsToBits(cw){
    const bits = [];
    for(const b of cw) for(let i=7;i>=0;i--) bits.push((b>>i)&1);
    return bits;
  }

  function makeMatrix(version){
    const size = 17 + 4*version;
    const m = Array.from({length:size}, () => new Array(size).fill(null));
    const reserved = Array.from({length:size}, () => new Array(size).fill(false));
    function setModule(r,c,val){ if(r>=0&&r<size&&c>=0&&c<size){ m[r][c]=val; reserved[r][c]=true; } }
    function placeFinder(r0,c0){
      for(let i=-1;i<=7;i++) for(let j=-1;j<=7;j++){
        const rr=r0+i, cc=c0+j;
        if(rr<0||rr>=size||cc<0||cc>=size) continue;
        if(i>=0&&i<=6&&j>=0&&j<=6){
          const val = (i===0||i===6||j===0||j===6||(i>=2&&i<=4&&j>=2&&j<=4)) ? 1 : 0;
          setModule(rr,cc,val);
        } else {
          setModule(rr,cc,0);
        }
      }
    }
    placeFinder(0,0); placeFinder(0,size-7); placeFinder(size-7,0);
    for(let i=8;i<size-8;i++){ const val = i%2===0?1:0; setModule(6,i,val); setModule(i,6,val); }
    const coords = ALIGNMENT_COORDS[version] || [];
    for(const r of coords) for(const c of coords){
      if((r<=8&&c<=8)||(r<=8&&c>=size-9)||(r>=size-9&&c<=8)) continue;
      for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++){
        const val = Math.max(Math.abs(i),Math.abs(j)) !== 1 ? 1 : 0;
        setModule(r+i,c+j,val);
      }
    }
    setModule(4*version+9, 8, 1); // الوحدة الداكنة الثابتة
    for(let i=0;i<8;i++){
      reserved[8][i]=true; reserved[i][8]=true;
      if(m[8][i]===null) m[8][i]=0;
      if(m[i][8]===null) m[i][8]=0;
    }
    for(let i=size-8;i<size;i++){
      reserved[8][i]=true; reserved[i][8]=true;
      if(m[8][i]===null) m[8][i]=0;
      if(m[i][8]===null) m[i][8]=0;
    }
    reserved[8][8]=true;
    if(m[8][8]===null) m[8][8]=0;
    if(version >= 7){
      for(let i=0;i<6;i++) for(let j=0;j<3;j++){
        reserved[size-11+j][i]=true; reserved[i][size-11+j]=true;
        if(m[size-11+j][i]===null) m[size-11+j][i]=0;
        if(m[i][size-11+j]===null) m[i][size-11+j]=0;
      }
    }
    return {m, reserved, size};
  }

  function placeData(m, reserved, size, bits){
    let dirUp = true, bitIdx = 0, col = size-1;
    while(col > 0){
      if(col === 6) col--;
      for(let rowI=0; rowI<size; rowI++){
        const row = dirUp ? (size-1-rowI) : rowI;
        for(const c of [col, col-1]){
          if(!reserved[row][c]){
            m[row][c] = bitIdx < bits.length ? bits[bitIdx] : 0;
            bitIdx++;
          }
        }
      }
      dirUp = !dirUp;
      col -= 2;
    }
  }

  const MASK_FNS = [
    (r,c) => (r+c)%2===0,
    (r,c) => r%2===0,
    (r,c) => c%3===0,
    (r,c) => (r+c)%3===0,
    (r,c) => (Math.floor(r/2)+Math.floor(c/3))%2===0,
    (r,c) => (r*c)%2 + (r*c)%3 === 0,
    (r,c) => ((r*c)%2 + (r*c)%3)%2 === 0,
    (r,c) => ((r+c)%2 + (r*c)%3)%2 === 0,
  ];
  function applyMask(m, reserved, size, pattern){
    const out = m.map(row => row.slice());
    const fn = MASK_FNS[pattern];
    for(let r=0;r<size;r++) for(let c=0;c<size;c++){
      if(!reserved[r][c] && fn(r,c)) out[r][c] ^= 1;
    }
    return out;
  }

  function penaltyScore(m, size){
    let score = 0;
    for(let r=0;r<size;r++){
      let run=1;
      for(let c=1;c<size;c++){
        if(m[r][c]===m[r][c-1]) run++;
        else { if(run>=5) score += run-2; run=1; }
      }
      if(run>=5) score += run-2;
    }
    for(let c=0;c<size;c++){
      let run=1;
      for(let r=1;r<size;r++){
        if(m[r][c]===m[r-1][c]) run++;
        else { if(run>=5) score += run-2; run=1; }
      }
      if(run>=5) score += run-2;
    }
    for(let r=0;r<size-1;r++) for(let c=0;c<size-1;c++){
      const v=m[r][c];
      if(v===m[r][c+1] && v===m[r+1][c] && v===m[r+1][c+1]) score += 3;
    }
    const patt1=[1,0,1,1,1,0,1,0,0,0,0], patt2=[0,0,0,0,1,0,1,1,1,0,1];
    const eq = (a,b) => a.length===b.length && a.every((v,i)=>v===b[i]);
    for(let r=0;r<size;r++){
      const row = m[r];
      for(let c=0;c<=size-11;c++){
        const seg = row.slice(c,c+11);
        if(eq(seg,patt1)||eq(seg,patt2)) score += 40;
      }
    }
    for(let c=0;c<size;c++){
      const col = []; for(let r=0;r<size;r++) col.push(m[r][c]);
      for(let r=0;r<=size-11;r++){
        const seg = col.slice(r,r+11);
        if(eq(seg,patt1)||eq(seg,patt2)) score += 40;
      }
    }
    let dark=0; for(let r=0;r<size;r++) for(let c=0;c<size;c++) dark += m[r][c];
    const total = size*size;
    const pct = Math.floor(dark*100/total);
    const prev = pct - (pct%5), next = prev+5;
    score += Math.floor(Math.min(Math.abs(prev-50), Math.abs(next-50))/5) * 10;
    return score;
  }

  function setFormatInfo(m, size, ecLevel, maskPattern){
    const data5 = (EC_LEVEL_BITS[ecLevel]<<3) | maskPattern;
    const fmt = bchFormatInfo(data5);
    const bits = []; for(let i=14;i>=0;i--) bits.push((fmt>>i)&1);
    const pos1 = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
    pos1.forEach(([r,c],i) => m[r][c] = bits[i]);
    const posCol = [[size-1,8],[size-2,8],[size-3,8],[size-4,8],[size-5,8],[size-6,8],[size-7,8]];
    posCol.forEach(([r,c],i) => m[r][c] = bits[i]);
    const posRow = [[8,size-8],[8,size-7],[8,size-6],[8,size-5],[8,size-4],[8,size-3],[8,size-2],[8,size-1]];
    posRow.forEach(([r,c],i) => m[r][c] = bits[7+i]);
  }
  function setVersionInfo(m, size, version){
    if(version < 7) return;
    const vinfo = bchVersionInfo(version);
    const bits = []; for(let i=0;i<18;i++) bits.push((vinfo>>i)&1); // LSB أولاً
    let idx=0;
    for(let c=0;c<6;c++) for(let r=0;r<3;r++){
      m[size-11+r][c] = bits[idx];
      m[c][size-11+r] = bits[idx];
      idx++;
    }
  }

  function generate(text, ecLevel){
    ecLevel = ecLevel || 'M';
    const dataBytes = utf8Bytes(text);
    const version = selectVersionAndEc(dataBytes.length, ecLevel);
    const cw = buildCodewords(dataBytes, version, ecLevel);
    const bits = codewordsToBits(cw);
    const {m, reserved, size} = makeMatrix(version);
    placeData(m, reserved, size, bits);
    let bestMask=null, bestScore=null, bestMatrix=null;
    for(let p=0;p<8;p++){
      const cand = applyMask(m, reserved, size, p);
      const sc = penaltyScore(cand, size);
      if(bestScore===null || sc<bestScore){ bestScore=sc; bestMask=p; bestMatrix=cand; }
    }
    setFormatInfo(bestMatrix, size, ecLevel, bestMask);
    setVersionInfo(bestMatrix, size, version);
    return {matrix: bestMatrix, size, version};
  }

  // ---- توليد SVG جاهز للعرض/الطباعة ----
  function toSVG(text, opts){
    opts = opts || {};
    const ecLevel = opts.ecLevel || 'M';
    const moduleSize = opts.moduleSize || 4;
    const border = opts.border !== undefined ? opts.border : 4;
    const dark = opts.dark || '#0E3D3B';
    const light = opts.light || '#FFFFFF';
    const {matrix, size} = generate(text, ecLevel);
    const total = (size + border*2) * moduleSize;
    let rects = '';
    for(let r=0;r<size;r++){
      for(let c=0;c<size;c++){
        if(matrix[r][c]){
          rects += `<rect x="${(c+border)*moduleSize}" y="${(r+border)*moduleSize}" width="${moduleSize}" height="${moduleSize}"/>`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total}" height="${total}">` +
      `<rect width="${total}" height="${total}" fill="${light}"/>` +
      `<g fill="${dark}">${rects}</g></svg>`;
  }

  return { generate, toSVG };
})();
window.QR = QR;
