const SVG_NS = "http://www.w3.org/2000/svg";
const VIEWBOX_SIZE = 640;

const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M341.8 72.6C329.5 61.2 310.5 61.2 298.3 72.6L74.3 280.6C64.7 289.6 61.5 303.5 66.3 315.7C71.1 327.9 82.8 336 96 336L112 336L112 512C112 547.3 140.7 576 176 576L464 576C499.3 576 528 547.3 528 512L528 336L544 336C557.2 336 569 327.9 573.8 315.7C578.6 303.5 575.4 289.5 565.8 280.6L341.8 72.6zM304 384L336 384C362.5 384 384 405.5 384 432L384 528L256 528L256 432C256 405.5 277.5 384 304 384z"/></svg>`;

export class SvgEditorApp {
    constructor() {
        this.currentPathData = [];
        this.pointsVisible = true; 
        this.outputMode = 'full';
        this.processedImageSrc = null;

        this.bindElements();
        this.initializeTheme();
        this.bindEvents();

        this.processRawSVG(DEFAULT_SVG);
    }

    bindElements() {
        this.bodyEl = document.body;
        this.btnThemeToggle = document.getElementById('btn-theme-toggle');

        this.svgOutput = document.getElementById('svg-output');
        this.hiddenWorkspace = document.getElementById('hidden-workspace');

        this.svgLayer = document.getElementById('svg-layer');
        this.pointsLayer = document.getElementById('points-layer');

        this.btnTogglePoints = document.getElementById('btn-toggle-points');
        this.btnModeFull = document.getElementById('btn-mode-full');
        this.btnModePath = document.getElementById('btn-mode-path');
        this.btnCopy = document.getElementById('btn-copy');
        this.btnDownload = document.getElementById('btn-download');

        this.finesseWrapper = document.getElementById('finesse-wrapper');
        this.finesseSlider = document.getElementById('finesse-slider');
    }

    bindEvents() {
        
        this.bodyEl.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.bodyEl.classList.add('dragover');
        });

        this.bodyEl.addEventListener('dragleave', () => {
            this.bodyEl.classList.remove('dragover');
        });

        this.bodyEl.addEventListener('drop', (e) => this.handleFileDrop(e));        
        document.addEventListener('paste', (e) => this.handlePaste(e));        
        this.btnThemeToggle.addEventListener('click', () => this.toggleTheme());
        this.btnTogglePoints.addEventListener('click', () => this.togglePoints());

        this.btnModeFull.addEventListener('click', () => this.setOutputMode('full'));
        this.btnModePath.addEventListener('click', () => this.setOutputMode('path'));
        this.btnCopy.addEventListener('click', () => this.copyToClipboard());
        this.btnDownload.addEventListener('click', () => this.downloadOutput());

        this.finesseSlider.addEventListener('input', () => this.handleSliderChange());
    }

    
    initializeTheme() {
        
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme) {
            this.bodyEl.classList.add(savedTheme);
            return;
        }        
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            this.bodyEl.classList.add('dark');
        } else {
            this.bodyEl.classList.add('light');
        }        
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
            if (!localStorage.getItem('theme')) { 
                this.bodyEl.classList.remove('light', 'dark');
                this.bodyEl.classList.add(e.matches ? 'dark' : 'light');
            }
        });
    }

    toggleTheme() {
        const isDark = this.bodyEl.classList.contains('dark');
        this.bodyEl.classList.remove('light', 'dark');
        const newTheme = isDark ? 'light' : 'dark';
        this.bodyEl.classList.add(newTheme);
        localStorage.setItem('theme', newTheme); 
    }

    
    handleFileDrop(e) {
        e.preventDefault();
        this.bodyEl.classList.remove('dragover');

        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const file = e.dataTransfer.files[0];
            this.processFile(file);
        }
    }

    handlePaste(e) {
        const items = (e.clipboardData || e.originalEvent.clipboardData).items;

        for (const item of items) {
            if (item.type.indexOf('image') === 0) {
                
                const blob = item.getAsFile();
                this.processFile(blob);
                return;
            } else if (item.type === 'text/plain') {
                
                item.getAsString((text) => {
                    const trimmed = text.trim();
                    if (trimmed.toLowerCase().startsWith('<svg') && trimmed.toLowerCase().endsWith('</svg>')) {
                        this.processRawSVG(text);
                    }
                });
                return;
            }
        }
    }

    processFile(file) {
        if (file.type === 'image/svg+xml') {
            const reader = new FileReader();
            reader.onload = (event) => {
                this.finesseWrapper.classList.remove('active');
                this.processedImageSrc = null;
                this.processRawSVG(event.target.result);
            };
            reader.readAsText(file);
        } else if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = (event) => {
                this.preprocessImageForTracing(event.target.result);
            };
            reader.readAsDataURL(file);
        }
    }

    
    preprocessImageForTracing(imgDataUrl) {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(img, 0, 0);

            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imgData.data;

            
            const isBgTransparent = data[3] < 128;
            const bgR = data[0], bgG = data[1], bgB = data[2];
            const tolerance = 60; 

            for (let i = 0; i < data.length; i += 4) {
                const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];

                if (a < 128) {
                    
                    data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = 255;
                    continue;
                }

                if (!isBgTransparent) {
                    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
                    if (dist < tolerance) {
                        
                        data[i] = 255; data[i + 1] = 255; data[i + 2] = 255; data[i + 3] = 255;
                    } else {
                        
                        data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
                    }
                } else {
                    
                    data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 255;
                }
            }

            ctx.putImageData(imgData, 0, 0);

            this.processedImageSrc = canvas.toDataURL();
            this.finesseWrapper.classList.add('active');
            this.runPotrace();
        };
        img.src = imgDataUrl;
    }

    runPotrace() {
        if (!this.processedImageSrc) return;        
        const finesseValue = parseFloat(this.finesseSlider.value);
        const optTolerance = 1.0 - (finesseValue / 2.0); 

        Potrace.setParameter({
            turnpolicy: "minority",
            turdsize: 2,
            optcurve: true,
            alphamax: 1, 
            opttolerance: optTolerance 
        });

        Potrace.loadImageFromUrl(this.processedImageSrc);
        Potrace.process(() => {
            const svgStr = Potrace.getSVG(1); 
            this.processRawSVG(svgStr, true); 
        });
    }

    handleSliderChange() {
        this.runPotrace();
    }

    
    processRawSVG(rawSvg, isFromPotrace = false) {
        if (!rawSvg || !rawSvg.trim()) {
            this.clearWorkspace();
            return;
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(rawSvg, "image/svg+xml");
        const svgElement = doc.documentElement;

        if (svgElement.tagName.toLowerCase() !== 'svg') return;        
        if (!isFromPotrace) {
            this.finesseWrapper.classList.remove('active');
            this.processedImageSrc = null;
        }        
        this.hiddenWorkspace.innerHTML = '';
        this.hiddenWorkspace.appendChild(svgElement);        
        const transformInfo = this.calculateViewBoxTransform(svgElement);
        let rootMatrix = svgElement.createSVGMatrix();

        if (!transformInfo.isPerfectBox) {
            rootMatrix = rootMatrix.translate(transformInfo.offsetX, transformInfo.offsetY)
                .scale(transformInfo.scale);
        }        
        this.convertStandardShapesToPaths(svgElement);        
        let mergedPathData = [];
        const paths = svgElement.querySelectorAll('path');

        paths.forEach(path => {
            if (!path.hasAttribute('d')) return;

            
            const ctm = path.getCTM();
            
            const transformMatrix = ctm ? rootMatrix.multiply(ctm) : rootMatrix;

            
            const pathData = path.getPathData({ normalize: true });

            
            const transformedData = this.transformPathData(pathData, transformMatrix);
            mergedPathData = mergedPathData.concat(transformedData);
        });        
        this.currentPathData = mergedPathData;
        this.updateView();        
        this.hiddenWorkspace.innerHTML = '';
    }

    transformPathData(pathData, matrix) {
        return pathData.map(segment => {
            const newSegment = { type: segment.type, values: [...segment.values] };

            if (segment.type === 'M' || segment.type === 'L') {
                const pt = this.transformPoint(segment.values[0], segment.values[1], matrix);
                newSegment.values = [this.round(pt.x), this.round(pt.y)];
            } else if (segment.type === 'C') {
                const p1 = this.transformPoint(segment.values[0], segment.values[1], matrix);
                const p2 = this.transformPoint(segment.values[2], segment.values[3], matrix);
                const p3 = this.transformPoint(segment.values[4], segment.values[5], matrix);
                newSegment.values = [
                    this.round(p1.x), this.round(p1.y),
                    this.round(p2.x), this.round(p2.y),
                    this.round(p3.x), this.round(p3.y)
                ];
            }
            
            return newSegment;
        });
    }

    
    transformPoint(x, y, m) {
        return {
            x: m.a * x + m.c * y + m.e,
            y: m.b * x + m.d * y + m.f
        };
    }

    
    updateView() {
        const dString = this.buildDString(this.currentPathData);        
        this.svgLayer.innerHTML = `<path d="${dString}" />`;        
        this.renderPoints();        
        this.updateOutputText();
    }

    renderPoints() {
        this.pointsLayer.innerHTML = '';
        if (!this.pointsVisible) return;

        this.currentPathData.forEach(segment => {
            if (segment.type === 'Z') return;

            
            const xIndex = segment.values.length - 2;
            const yIndex = segment.values.length - 1;

            const cx = segment.values[xIndex];
            const cy = segment.values[yIndex];

            const circle = document.createElementNS(SVG_NS, 'circle');
            circle.setAttribute('cx', cx);
            circle.setAttribute('cy', cy);
            circle.setAttribute('r', '3'); 
            circle.setAttribute('class', 'point-handle');
            this.pointsLayer.appendChild(circle);
        });
    }

    togglePoints() {
        this.pointsVisible = !this.pointsVisible;
        this.btnTogglePoints.classList.toggle('active', this.pointsVisible);
        this.btnTogglePoints.textContent = this.pointsVisible ? "Hide Points" : "Show Points";
        this.renderPoints();
    }

    setOutputMode(mode) {
        this.outputMode = mode;
        this.btnModeFull.classList.toggle('active', mode === 'full');
        this.btnModePath.classList.toggle('active', mode === 'path');
        this.updateOutputText();
    }

    copyToClipboard() {
        const content = this.svgOutput.value;
        if (!content) return;

        navigator.clipboard.writeText(content).then(() => {
            const originalText = this.btnCopy.textContent;
            this.btnCopy.textContent = "Copied!";

            setTimeout(() => {
                this.btnCopy.textContent = originalText;
            }, 2000);
        });
    }

    downloadOutput() {
        const content = this.svgOutput.value;
        if (!content) return;

        const isFullSvg = this.outputMode === 'full';
        const fileType = isFullSvg ? 'image/svg+xml' : 'text/plain';
        const fileName = isFullSvg ? 'icon.svg' : 'path.txt';

        const blob = new Blob([content], { type: fileType });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();        
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    
    buildDString(pathDataArray) {
        let d = "";
        pathDataArray.forEach(seg => {
            d += seg.type; 
            if (seg.values && seg.values.length > 0) {
                
                d += seg.values.join(' ');
            }
        });        
        
        d = d.replace(/([a-zA-Z])\s+/g, "$1");

        return d.trim();
    }

    updateOutputText() {
        const cleanD = this.buildDString(this.currentPathData);

        if (!cleanD) {
            this.svgOutput.value = "";
            return;
        }

        if (this.outputMode === 'full') {
            
            this.svgOutput.value = `<svg xmlns="${SVG_NS}" viewBox="0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}"><path d="${cleanD}"/></svg>`;
        } else {
            
            this.svgOutput.value = cleanD;
        }
    }

    calculateViewBoxTransform(svgElement) {
        let minX = 0, minY = 0, width = VIEWBOX_SIZE, height = VIEWBOX_SIZE;
        const originalViewBox = svgElement.getAttribute('viewBox');

        if (originalViewBox) {
            const parts = originalViewBox.split(/[\s,]+/).map(parseFloat).filter(n => !isNaN(n));
            if (parts.length === 4) {
                [minX, minY, width, height] = parts;
            }
        } else {
            
            const w = svgElement.getAttribute('width');
            const h = svgElement.getAttribute('height');
            if (w && h) {
                width = parseFloat(w);
                height = parseFloat(h);
            }
        }        
        const isPerfectBox = (minX === 0 && minY === 0 && width === VIEWBOX_SIZE && height === VIEWBOX_SIZE);        
        const scaleX = VIEWBOX_SIZE / width;
        const scaleY = VIEWBOX_SIZE / height;
        const scale = Math.min(scaleX, scaleY);        
        const newWidth = width * scale;
        const newHeight = height * scale;
        const offsetX = (VIEWBOX_SIZE - newWidth) / 2 - (minX * scale);
        const offsetY = (VIEWBOX_SIZE - newHeight) / 2 - (minY * scale);

        return { scale, offsetX, offsetY, isPerfectBox };
    }

    
    convertStandardShapesToPaths(svg) {
        
        svg.querySelectorAll('circle').forEach(c => {
            const cx = parseFloat(c.getAttribute('cx')) || 0;
            const cy = parseFloat(c.getAttribute('cy')) || 0;
            const r = parseFloat(c.getAttribute('r')) || 0;
            if (r > 0) this.replaceWithPath(c, `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`);
        });        
        svg.querySelectorAll('rect').forEach(r => {
            const x = parseFloat(r.getAttribute('x')) || 0;
            const y = parseFloat(r.getAttribute('y')) || 0;
            const w = parseFloat(r.getAttribute('width')) || 0;
            const h = parseFloat(r.getAttribute('height')) || 0;
            if (w > 0 && h > 0) this.replaceWithPath(r, `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`);
        });        
        svg.querySelectorAll('ellipse').forEach(e => {
            const cx = parseFloat(e.getAttribute('cx')) || 0;
            const cy = parseFloat(e.getAttribute('cy')) || 0;
            const rx = parseFloat(e.getAttribute('rx')) || 0;
            const ry = parseFloat(e.getAttribute('ry')) || 0;
            if (rx > 0 && ry > 0) this.replaceWithPath(e, `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`);
        });        
        svg.querySelectorAll('polygon, polyline').forEach(poly => {
            const pointsStr = poly.getAttribute('points');
            if (!pointsStr) return;

            const pts = pointsStr.trim().split(/[\s,]+/).map(parseFloat).filter(n => !isNaN(n));
            if (pts.length < 2) return;

            let d = `M ${pts[0]} ${pts[1]} `;
            for (let i = 2; i < pts.length; i += 2) {
                if (pts[i + 1] !== undefined) d += `L ${pts[i]} ${pts[i + 1]} `;
            }

            if (poly.tagName.toLowerCase() === 'polygon') d += "Z"; 
            this.replaceWithPath(poly, d);
        });        
        svg.querySelectorAll('line').forEach(l => {
            const x1 = parseFloat(l.getAttribute('x1')) || 0;
            const y1 = parseFloat(l.getAttribute('y1')) || 0;
            const x2 = parseFloat(l.getAttribute('x2')) || 0;
            const y2 = parseFloat(l.getAttribute('y2')) || 0;
            this.replaceWithPath(l, `M ${x1} ${y1} L ${x2} ${y2}`);
        });
    }

    replaceWithPath(originalElement, dString) {
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', dString);
        
        
        originalElement.replaceWith(path);
    }

    
    round(value) {
        
        return Number((Math.round(value * 10) / 10).toFixed(1));
    }

    clearWorkspace() {
        this.svgOutput.value = '';
        this.svgLayer.innerHTML = '';
        this.pointsLayer.innerHTML = '';
        this.currentPathData = [];
    }
}


document.addEventListener('DOMContentLoaded', () => {
    new SvgEditorApp();
});