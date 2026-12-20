"""Fetch pinned browser dependencies and build the distributable editor.

Run once when preparing a release, not on the public server.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import urllib.request
import hashlib
import gzip
import json
import re

ROOT = Path(__file__).resolve().parents[1]
ASSETS = {
    'tesseract/tesseract.min.js': 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    'tesseract/worker.min.js': 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    'tesseract/LICENSE': 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/LICENSE.md',
    'core/LICENSE': 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/LICENSE',
    'mediabunny/mediabunny.mjs': 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.5/dist/bundles/mediabunny.mjs',
    'mediabunny/LICENSE': 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.5/LICENSE',
}
for variant in ['lstm', 'simd-lstm']:
    for ext in ['wasm.js', 'wasm']:
        name = f'tesseract-core-{variant}.{ext}'
        ASSETS['core/' + name] = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/' + name
for lang in ['eng', 'ara']:
    ASSETS[f'lang/{lang}.traineddata.gz'] = f'https://cdn.jsdelivr.net/npm/@tesseract.js-data/{lang}@1.0.0/4.0.0_best_int/{lang}.traineddata.gz'

# Official Tesseract.js distribution of tessdata_fast (LSTM-only).
FAST_REVISION = '806cd9adc8c6e8abc11c782db1818c990576bebc'
FAST_SOURCE = f'https://raw.githubusercontent.com/naptha/tessdata/{FAST_REVISION}'
for lang in ['chi_sim', 'spa', 'fra', 'deu', 'rus', 'tur']:
    ASSETS[f'lang/{lang}.traineddata.gz'] = f'{FAST_SOURCE}/4.0.0_fast/{lang}.traineddata.gz'
ASSETS['lang/LICENSE'] = f'{FAST_SOURCE}/LICENSE'


def fetch_asset(pair):
    name, url = pair
    destination = ROOT / 'vendor' / name
    destination.parent.mkdir(parents=True, exist_ok=True)
    if not destination.exists():
        with urllib.request.urlopen(url, timeout=120) as response:
            data = response.read()
        if name.endswith('.traineddata.gz'):
            if len(gzip.decompress(data)) < 100000:
                raise RuntimeError('Invalid language data: ' + name)
        destination.write_bytes(data)
    data = destination.read_bytes()
    if not data:
        raise RuntimeError('Empty dependency: ' + name)
    if name.endswith('.traineddata.gz'):
        if len(gzip.decompress(data)) < 100000:
            raise RuntimeError('Invalid language data: ' + name)
    if len(data) > 25 * 1024 * 1024:
        raise RuntimeError('Asset exceeds Cloudflare 25 MiB limit: ' + name)
    return {'file': 'vendor/' + name, 'source': url, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}


def replace_once(text, before, after):
    if text.count(before) != 1:
        raise RuntimeError('Unexpected source version: ' + before[:70])
    return text.replace(before, after, 1)


def build_editor():
    page = ROOT / 'app.html'
    html = page.read_text(encoding='utf-8')
    if '<script type="module" src="app.js"></script>' in html:
        if (ROOT / 'app.js').is_file():
            return
        raise RuntimeError('app.html references app.js, but the editor bundle is missing')
    script = re.search(r'<script type="module">(.*?)</script>', html, re.S).group(1)
    script = replace_once(script, "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js", './vendor/tesseract/tesseract.min.js')
    script = replace_once(script, "https://cdn.jsdelivr.net/npm/mediabunny@1.66.5/+esm", './vendor/mediabunny/mediabunny.mjs')
    script = replace_once(script, 'Tesseract.createWorker(ocrLang)', "Tesseract.createWorker(ocrLang,1,{workerPath:'./vendor/tesseract/worker.min.js',corePath:'./vendor/core',langPath:'./vendor/lang',workerBlobURL:false,logger:m=>{if(job===j&&!j.stop&&m.status==='loading language traineddata')progress(j,.01,L('Loading OCR language…','تحميل لغة القراءة…'))}})")
    script = replace_once(script, 'if(!window.VideoEncoder)throw Error();', "ext='mp4';if(!window.VideoEncoder)throw Error();")
    script = replace_once(script, "blob=await encodeWithAudio(j,out,mime)", "blob=await encodeWithAudio(j,out,mime);j.audioPreserved=true")
    script = replace_once(script, "${L('Processed locally','تمت المعالجة محلياً')}</p><a", "${L('Processed locally','تمت المعالجة محلياً')}</p>${!demo&&audioAvailable&&!j.audioPreserved?'<p role=\"alert\">'+L('This export has NO AUDIO: audio capture failed. The original file is unchanged.','هذا التصدير بدون صوت: تعذر التقاط الصوت. الملف الأصلي لم يتغير.')+'</p>':''}<a")
    script = replace_once(script, "'Force solid black on enabled masks','استخدم الأسود لكل حجب مفعّل'),false", "'Force solid black on enabled masks','استخدم الأسود لكل حجب مفعّل'),true")
    script = replace_once(script, "'OCR unavailable. Check CDN and worker permissions, or draw redactions manually.'", "'OCR failed. Check that the local engine files loaded, or draw redactions manually.'")
    script = replace_once(script, "if(!file||busy)return;", "if(!file||busy||rec)return;")
    script = replace_once(script, "let url=URL.createObjectURL(file),tmp=document.createElement('video');", "let loadJob=startJob('load',L('Loading video locally','فتح الفيديو محلياً'));let url=URL.createObjectURL(file),tmp=document.createElement('video');")
    script = replace_once(script, "let lenLabel=Math.round(len);reset();", "check(loadJob);let lenLabel=Math.round(len);reset();")
    script = replace_once(script, "filename=file.name||'Screen recording.webm';", "filename=file.name||'Screen recording.webm';sourceInfo={name:filename,size:file.size,lastModified:file.lastModified,duration:len};loadJob.at=0;")
    script = replace_once(script, "scene(0);thumbnails();chrome();let strip", "check(loadJob);restoreLinkedProject();scene(0);thumbnails();chrome();let strip")
    script = replace_once(script, "for(let i=0;i<20&&srcURL===url;i++){await frameAt", "for(let i=0;i<20&&srcURL===url;i++){check(loadJob);progress(loadJob,i/20,L('Preparing preview…','تجهيز المعاينة…'));await frameAt")
    script = replace_once(script, "}catch{URL.revokeObjectURL(url);if(srcURL===url)", "}catch(error){if(loadJob.stop)return;URL.revokeObjectURL(url);if(srcURL===url)")
    script = replace_once(script, "}finally{tmp.removeAttribute('src');tmp.load()}}", "}finally{if(srcURL!==url)URL.revokeObjectURL(url);tmp.removeAttribute('src');tmp.load();finish(loadJob)}}")
    script = replace_once(script, "function loadDemo(){reset();demo=true;", "function loadDemo(){if(busy||rec)return;pendingProject=null;sourceInfo=null;filename='';reset();demo=true;")
    script = replace_once(script, "function exportDialog(){pause();", "function exportDialog(){if(busy||rec)return;pause();")
    script = replace_once(script, "async function scan(){let rs;", "async function scan(){if(busy||rec)return;let rs;")
    script = replace_once(script, "async function record(){if(rec)", "async function record(){if(busy)return;if(rec)")
    script = replace_once(script, "video.playbackRate=1;r.start(250);", "video.playbackRate=1;renderExport(j,out,0);r.start(250);")
    script = replace_once(script, "while(video.currentTime<duration-.02){check(j);", "while(!video.ended&&video.currentTime<duration-.02){check(j);if(document.hidden||performance.now()-start>(duration+20)*1000)throw Error('Export interrupted');")
    script = replace_once(script, "function timeout(p,ms=15000){return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(Error('Timeout')),ms))])}", "function timeout(p,ms=15000){let timer;return Promise.race([p,new Promise((_,rej)=>{timer=setTimeout(()=>rej(Error('Timeout')),ms)})]).finally(()=>clearTimeout(timer))}")
    script = replace_once(script, "job.recorder?.state==='recording'&&job.recorder.stop();finish(job)", "job.recorder?.state==='recording'&&job.recorder.stop();if($('status'))$('status').textContent=L('Cancelling…','جارٍ الإلغاء…')")
    script = replace_once(script, "if(Math.abs(v.currentTime-n)<.0001", "if(Math.abs(v.currentTime-n)<.0001")
    script = replace_once(script, "<h1><svg viewBox", '<a href="index.html" aria-label="RedactZoom home"><h1><svg viewBox')
    script = replace_once(script, '</svg>RedactZoom</h1><div', '</svg>RedactZoom</h1></a><div')
    script = replace_once(script, "${btn('upload','upload',", "${btn('saveProject','download',L('Save project','حفظ المشروع'),'outline')}${btn('openProject','folder',L('Open project','فتح مشروع'),'outline')}${btn('upload','upload',")
    script = replace_once(script, "$('lang').onclick=", "$('saveProject').onclick=saveProjectFile;$('openProject').onclick=()=>$('projectPick').click();$('lang').onclick=")
    script = replace_once(script, "const PROJECT_KEY='redactzoom-project-v1';", "const PROJECT_KEY='redactzoom-project-v1';let pendingProject=null,sourceInfo=null,projectImportVersion=0,exportDownloadURL=null;")
    script = re.sub(r' function persistProject\(\).*?\n', ' function persistProject(){if(booting||pendingProject)return;try{localStorage.setItem(PROJECT_KEY,JSON.stringify(projectData()))}catch{}}\n', script, count=1)
    script = re.sub(r' function recoverProject\(\).*?\n', " function recoverProject(){try{let d=validateProject(JSON.parse(localStorage.getItem(PROJECT_KEY)||'null'));if(!d)return false;if(!d.demo){pendingProject=d;notify(L('Saved project found. Upload the same video to restore edits.','يوجد مشروع محفوظ. ارفع نفس الفيديو لاستعادة التعديلات.'),10000);return false}applyProject(d);return true}catch{return false}}\n", script, count=1)
    extra = (ROOT / 'tools' / 'project-functions.js').read_text(encoding='utf-8')
    script = script.replace("'use strict';", "'use strict';\n" + extra, 1)
    html = re.sub(r'<script type="module">.*?</script>', '<script type="module" src="app.js"></script>', html, flags=re.S)
    html = html.replace('<body><header', '<body><input type="file" id="projectPick" accept="application/json,.json" hidden><header', 1)
    html = html.replace("script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net", "script-src 'self' 'wasm-unsafe-eval'").replace("worker-src 'self' blob: https://cdn.jsdelivr.net", "worker-src 'self'").replace("connect-src 'self' https://cdn.jsdelivr.net", "connect-src 'self' blob:")
    (ROOT / 'app.js').write_text(script, encoding='utf-8')
    page.write_text(html, encoding='utf-8')


if __name__ == '__main__':
    with ThreadPoolExecutor(max_workers=6) as pool:
        manifest = list(pool.map(fetch_asset, ASSETS.items()))
    (ROOT / 'vendor' / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    build_editor()
    print(json.dumps({'assets': len(manifest), 'bytes': sum(x['bytes'] for x in manifest), 'editor': 'app.js'}, indent=2))
