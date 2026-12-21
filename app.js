const el = (id) => document.getElementById(id);

const pdfFileInput = el('pdfFile');
const dropzone = el('dropzone');
const fileNameEl = el('fileName');
const fileInfoEl = el('fileInfo');
const layoutEl = el('layout');
const orientationEl = el('orientation');
const duplexEl = el('duplex');
const duplexOptionsEl = el('duplexOptions');
const flipModeEl = el('flipMode');
const duplexOrderEl = el('duplexOrder');
const blankPagesInputEl = el('blankPagesInput');
const marginRangeEl = el('marginRange');
const gapRangeEl = el('gapRange');
const marginValEl = el('marginVal');
const gapValEl = el('gapVal');
const drawBorderEl = el('drawBorder');
const showPageNumEl = el('showPageNum');
const fillCellEl = el('fillCell');
const previewGridsEl = el('previewGrids');
const previewBadgeEl = el('previewBadge');
const generateBtn = el('generateBtn');
const progressWrap = el('progressWrap');
const progressBar = el('progressBar');
const statusEl = el('status');
const resultSection = el('resultSection');
const resultStats = el('resultStats');
const pdfPreviewFrame = el('pdfPreviewFrame');
const downloadBtn = el('downloadBtn');
const openTabBtn = el('openTabBtn');
const themeToggle = el('themeToggle');

let selectedFile = null;
let generatedPdfUrl = null;
let generatedFileName = 'micro_xerox.pdf';

// Theme Toggle
themeToggle.addEventListener('click', () => {
  document.body.classList.toggle('dark');
});

// Range Labels
marginRangeEl.addEventListener('input', () => marginValEl.textContent = marginRangeEl.value);
gapRangeEl.addEventListener('input', () => gapValEl.textContent = gapRangeEl.value);

// Grid mapping
function getGrid(count, orientation) {
  const portrait = { 2: [1, 2], 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3], 12: [3, 4], 16: [4, 4] };
  const landscape = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3], 12: [4, 3], 16: [4, 4] };
  return orientation === 'portrait' ? portrait[count] : landscape[count];
}

// Parse blank page insertion rules (e.g. "18", "18:3", "5, 18:2", "0:1")
function parseBlankRules(inputStr) {
  const map = new Map();
  if (!inputStr || !inputStr.trim()) return map;

  const parts = inputStr.split(',');
  for (const raw of parts) {
    const token = raw.trim();
    if (!token) continue;

    const [afterStr, countStr] = token.split(':').map((s) => s.trim());
    const afterPage = parseInt(afterStr, 10);
    const count = countStr ? parseInt(countStr, 10) : 1;

    if (!Number.isNaN(afterPage) && afterPage >= 0 && !Number.isNaN(count) && count > 0) {
      map.set(afterPage, (map.get(afterPage) || 0) + count);
    }
  }
  return map;
}

// File Picker & Drag/Drop
pdfFileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));
dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
});

function handleFile(file) {
  if (!file || (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))) {
    setStatus('कृपया फक्त PDF फाईल निवडा.', 'err');
    return;
  }
  selectedFile = file;
  fileNameEl.textContent = file.name;
  fileInfoEl.textContent = `साईझ: ${(file.size / 1024 / 1024).toFixed(2)} MB • तयार आहे!`;
  statusEl.className = 'status';
  resultSection.hidden = true;
}

function setStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className = `status ${type}`;
}

// Live Layout Guide
function renderPreview() {
  const count = parseInt(layoutEl.value, 10);
  const orientation = orientationEl.value;
  const isDuplex = duplexEl.checked;
  const flipMode = flipModeEl.value;
  const [cols, rows] = getGrid(count, orientation);

  duplexOptionsEl.style.display = isDuplex ? 'block' : 'none';
  previewBadgeEl.textContent = isDuplex ? `Duplex ON (${flipMode === 'long' ? 'Long Edge' : 'Short Edge'})` : 'Single-Side';

  previewGridsEl.innerHTML = '';

  const buildSheet = (title, cells) => {
    const wrap = document.createElement('div');
    wrap.className = 'mini-sheet-wrap';
    wrap.innerHTML = `<div class="mini-sheet-title">${title}</div>`;
    const sheet = document.createElement('div');
    sheet.className = `mini-sheet ${orientation}`;
    sheet.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    sheet.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    cells.forEach(num => {
      const c = document.createElement('div');
      c.className = 'mini-cell';
      c.textContent = num;
      sheet.appendChild(c);
    });
    wrap.appendChild(sheet);
    return wrap;
  };

  if (!isDuplex) {
    const single = Array.from({ length: count }, (_, i) => i + 1);
    previewGridsEl.appendChild(buildSheet('शीट 1 (सरळ क्रम)', single));
  } else {
    const front = new Array(count).fill('');
    const back = new Array(count).fill('');
    for (let i = 0; i < count; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const frontNum = i * 2 + 1;
      const backNum = frontNum + 1;
      front[row * cols + col] = frontNum;

      const bCol = flipMode === 'long' ? (cols - 1 - col) : col;
      const bRow = flipMode === 'short' ? (rows - 1 - row) : row;
      back[bRow * cols + bCol] = backNum;
    }
    previewGridsEl.appendChild(buildSheet('पुढची बाजू (Front)', front));
    previewGridsEl.appendChild(buildSheet('मागची बाजू (Back)', back));
  }
}

[layoutEl, orientationEl, duplexEl, flipModeEl].forEach(input => input.addEventListener('change', renderPreview));
renderPreview();

// Generate High-Quality PDF & Preview (Blank-Page Safe + Custom Blank Page Insertion)
generateBtn.addEventListener('click', async () => {
  if (!selectedFile) {
    setStatus('कृपया आधी वरच्या प्लस (＋) बटणावरून PDF निवडा.', 'err');
    return;
  }
  if (typeof PDFLib === 'undefined') {
    setStatus('PDF लायब्ररी लोड झाली नाही. इंटरनेट तपासा आणि पेज रिफ्रेश करा.', 'err');
    return;
  }

  generateBtn.disabled = true;
  progressWrap.hidden = false;
  progressBar.style.width = '10%';
  setStatus('PDF वाचली जात आहे...', 'info');
  resultSection.hidden = true;

  try {
    const countPerSheet = parseInt(layoutEl.value, 10);
    const orientation = orientationEl.value;
    const isDuplex = duplexEl.checked;
    const flipMode = flipModeEl.value;
    const duplexOrder = duplexOrderEl.value;
    const blankRules = parseBlankRules(blankPagesInputEl.value);
    const margin = parseFloat(marginRangeEl.value);
    const gap = parseFloat(gapRangeEl.value);
    const drawBorder = drawBorderEl.checked;
    const showPageNum = showPageNumEl.checked;
    const fillCell = fillCellEl.checked;

    const [cols, rows] = getGrid(countPerSheet, orientation);
    const A4_W = orientation === 'portrait' ? 595.28 : 841.89;
    const A4_H = orientation === 'portrait' ? 841.89 : 595.28;
    const cellW = (A4_W - margin * 2 - gap * (cols - 1)) / cols;
    const cellH = (A4_H - margin * 2 - gap * (rows - 1)) / rows;

    const bytes = await selectedFile.arrayBuffer();
    const srcDoc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
    const totalSrc = srcDoc.getPageCount();
    progressBar.style.width = '25%';

    const outDoc = await PDFLib.PDFDocument.create();
    const font = showPageNum ? await outDoc.embedFont(PDFLib.StandardFonts.HelveticaBold) : null;
    const borderColor = PDFLib.rgb(0.55, 0.55, 0.55);
    const numColor = PDFLib.rgb(0.15, 0.15, 0.15);

    // Build final logical page sequence (original pages + inserted blank white pages)
    const sequence = [];
    let skippedCount = 0;
    let addedBlanks = 0;

    // Blank pages requested before page 1 (0:X)
    if (blankRules.has(0)) {
      const c = blankRules.get(0);
      for (let b = 0; b < c; b++) {
        sequence.push({ emb: null, origNum: null, isAddedBlank: true });
        addedBlanks++;
      }
    }

    for (let i = 0; i < totalSrc; i++) {
      let embPage = null;
      try {
        const srcPage = srcDoc.getPage(i);
        if (!srcPage.node.Contents()) {
          skippedCount++;
        } else {
          const [ep] = await outDoc.embedPdf(srcDoc, [i]);
          embPage = ep;
        }
      } catch (err) {
        console.warn(`पान ${i + 1} वगळले:`, err.message);
        skippedCount++;
      }

      sequence.push({ emb: embPage, origNum: i + 1, isAddedBlank: false });

      // Blank pages requested after original page (i + 1)
      const pageNo = i + 1;
      if (blankRules.has(pageNo)) {
        const c = blankRules.get(pageNo);
        for (let b = 0; b < c; b++) {
          sequence.push({ emb: null, origNum: null, isAddedBlank: true });
          addedBlanks++;
        }
      }

      if (i % 5 === 0 || i === totalSrc - 1) {
        const pct = 25 + Math.round(((i + 1) / totalSrc) * 45);
        progressBar.style.width = `${pct}%`;
        setStatus(`पेजेस प्रोसेस होत आहेत (${i + 1}/${totalSrc})...`, 'info');
      }
    }

    const totalSeq = sequence.length;

    const drawSlot = (page, seqIdx, col, row, isBack) => {
      const drawCol = (isBack && flipMode === 'long') ? (cols - 1 - col) : col;
      const drawRow = (isBack && flipMode === 'short') ? (rows - 1 - row) : row;
      const x = margin + drawCol * (cellW + gap);
      const y = A4_H - margin - (drawRow + 1) * cellH - drawRow * gap;

      if (drawBorder) {
        page.drawRectangle({ x, y, width: cellW, height: cellH, borderColor, borderWidth: 0.6 });
      }

      if (seqIdx !== null && seqIdx < totalSeq) {
        const item = sequence[seqIdx];
        if (item && item.emb) {
          const emb = item.emb;
          const pad = drawBorder ? 3 : 0;
          let w, h;
          if (fillCell) {
            w = cellW - pad * 2;
            h = cellH - pad * 2;
          } else {
            const scale = Math.min((cellW - pad * 2) / emb.width, (cellH - pad * 2) / emb.height);
            w = emb.width * scale;
            h = emb.height * scale;
          }
          page.drawPage(emb, {
            x: x + (cellW - w) / 2,
            y: y + (cellH - h) / 2,
            width: w,
            height: h
          });
        }

        // Only print original page number on original pages, not on added blank pages
        if (showPageNum && font && item && item.origNum !== null) {
          page.drawText(String(item.origNum), { x: x + 4, y: y + 4, size: 7, font, color: numColor });
        }
      }
    };

    if (isDuplex) {
      const pairPerSheet = countPerSheet * 2;
      const totalPairs = Math.ceil(totalSeq / pairPerSheet);

      if (duplexOrder === 'alternating') {
        for (let s = 0; s < totalPairs; s++) {
          const frontPage = outDoc.addPage([A4_W, A4_H]);
          const backPage = outDoc.addPage([A4_W, A4_H]);
          const base = s * pairPerSheet;
          for (let i = 0; i < countPerSheet; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const fIdx = base + i * 2;
            const bIdx = fIdx + 1;
            drawSlot(frontPage, fIdx < totalSeq ? fIdx : null, col, row, false);
            drawSlot(backPage, bIdx < totalSeq ? bIdx : null, col, row, true);
          }
        }
      } else {
        for (let s = 0; s < totalPairs; s++) {
          const frontPage = outDoc.addPage([A4_W, A4_H]);
          const base = s * pairPerSheet;
          for (let i = 0; i < countPerSheet; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const fIdx = base + i * 2;
            drawSlot(frontPage, fIdx < totalSeq ? fIdx : null, col, row, false);
          }
        }
        for (let s = 0; s < totalPairs; s++) {
          const backPage = outDoc.addPage([A4_W, A4_H]);
          const base = s * pairPerSheet;
          for (let i = 0; i < countPerSheet; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const bIdx = base + i * 2 + 1;
            drawSlot(backPage, bIdx < totalSeq ? bIdx : null, col, row, true);
          }
        }
      }
    } else {
      const totalSheets = Math.ceil(totalSeq / countPerSheet);
      for (let s = 0; s < totalSheets; s++) {
        const sheet = outDoc.addPage([A4_W, A4_H]);
        const base = s * countPerSheet;
        for (let i = 0; i < countPerSheet; i++) {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const idx = base + i;
          drawSlot(sheet, idx < totalSeq ? idx : null, col, row, false);
        }
      }
    }

    progressBar.style.width = '90%';
    const pdfBytes = await outDoc.save();
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });

    if (generatedPdfUrl) URL.revokeObjectURL(generatedPdfUrl);
    generatedPdfUrl = URL.createObjectURL(blob);

    const baseName = selectedFile.name.replace(/\.pdf$/i, '');
    generatedFileName = `${baseName}_micro_${countPerSheet}up${isDuplex ? '_duplex' : '_single'}.pdf`;

    pdfPreviewFrame.src = generatedPdfUrl;
    resultStats.textContent = `${totalSeq} पेजेस → ${outDoc.getPageCount()} A4 पेजेस`;
    resultSection.hidden = false;
    progressBar.style.width = '100%';

    const notes = [];
    if (addedBlanks > 0) notes.push(`${addedBlanks} कोरी पांढरी पाने जोडली`);
    if (skippedCount > 0) notes.push(`${skippedCount} रिकामी पाने सुरक्षितपणे वगळली`);
    const extraMsg = notes.length > 0 ? ` (${notes.join(', ')}).` : '';

    setStatus(`फायनल PDF तयार आहे!${extraMsg} खाली प्रिव्ह्यू तपासा आणि डाऊनलोड करा.`, 'ok');
    resultSection.scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    setStatus('त्रुटी आली: ' + (err.message || 'PDF प्रोसेस करता आली नाही.'), 'err');
  } finally {
    generateBtn.disabled = false;
    setTimeout(() => { progressWrap.hidden = true; progressBar.style.width = '0%'; }, 1000);
  }
});

// Download Button
downloadBtn.addEventListener('click', () => {
  if (!generatedPdfUrl) return;
  const a = document.createElement('a');
  a.href = generatedPdfUrl;
  a.download = generatedFileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
});

// Open in New Tab (Mobile friendly full preview)
openTabBtn.addEventListener('click', () => {
  if (generatedPdfUrl) window.open(generatedPdfUrl, '_blank');
});
