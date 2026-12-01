// Requires isolated Chrome on port 9227 and Vite on CAMERA_TEST_URL. Synthetic pixels only.
import assert from "node:assert/strict";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
const base = process.env.CAMERA_TEST_URL ?? "http://127.0.0.1:5181/dashboard/";
const noEditing = async () =>
  assert.equal(
    await b.evaluate(
      `!!document.querySelector('.scanic-corner-editor,.camera-zoom-screen') || ['마지막 사진 확대','편지 영역 수정','확대해서 글씨 확인'].some(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t))`,
    ),
    false,
  );
const confirmPhoto = async () => {
  await b.waitFor(
    "document.body.textContent.includes('이 사진으로 바꾸기') || document.body.textContent.includes('다음 장이 있나요?') || document.body.textContent.includes('확인했어요 · 이 사진 사용')",
  );
  await noEditing();
  if (
    await b.evaluate(
      "document.body.textContent.includes('확인했어요 · 이 사진 사용')",
    )
  )
    await b.click("확인했어요 · 이 사진 사용");
};
const selectFile = async () => {
  await b.evaluate(
    `(async()=>{const blob=await(await fetch(window.cameraSource.toDataURL('image/png'))).blob();const dt=new DataTransfer();dt.items.add(new File([blob],'synthetic-white-paper.png',{type:'image/png'}));const input=document.querySelector('.page-editor input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
};
try {
  await b.call("Emulation.setFocusEmulationEnabled", { enabled: true });
  await b.call("Page.navigate", { url: `${base}upload?backend=mock` });
  await b.call("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await b.waitFor("document.body.textContent.includes('수거 지역')");
  await b.evaluate(`(async()=>{
    window.cameraHidden=false;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.cameraHidden});
    const resource=(name)=>performance.getEntriesByType('resource').find(e=>e.name.includes('/'+name+'.js?v='))?.name;
    const React=(await import(resource('react'))).default;
    const {createRoot}=(await import(resource('react-dom_client'))).default;
    const {CameraCaptureFlow}=await import('${base}src/shared/camera/CameraCaptureFlow.tsx');
    const {PageEditor}=await import('${base}src/shared/ui/PageEditor.tsx');
    const {CameraShotProcessor}=await import('${base}src/shared/camera/CameraShotProcessor.tsx');
    const {detectDocumentQuad,releaseDocumentDetector}=await import('${base}src/shared/camera/documentDetector.ts');
    const {countSupportedEdges}=await import('${base}src/shared/camera/boundaryEvidence.ts');
    window.releaseDetector=releaseDocumentDetector;
    const canvas=document.createElement('canvas');canvas.width=900;canvas.height=1200;
    const ctx=canvas.getContext('2d');
    window.paintPaper=(color='#fffbe8')=>{ctx.fillStyle='#ffffff';ctx.fillRect(0,0,900,1200);ctx.fillStyle=color;ctx.fillRect(90,100,720,1000);ctx.fillStyle='#4c4840';ctx.font='24px sans-serif';for(let y=180;y<1000;y+=48)ctx.fillText('합성 편지입니다. 오늘 하루도 잘 지내세요.',135,y);};
    window.paintPaper();window.cameraSource=canvas;
    const frame=()=>({canvas,photo:{id:crypto.randomUUID(),name:'synthetic.jpg',src:canvas.toDataURL('image/jpeg',.9)},preShotMotion:0,liveQuad:null});
    const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
    window.cameraResults=[];window.cameraFrames=[];window.cameraStreams=[];
    window.syntheticCamera=async()=>{const stream=canvas.captureStream(0);window.cameraStreams.push(stream);const track=stream.getVideoTracks()[0];if(window.slowFocus){track.getCapabilities=()=>({focusMode:['continuous']});track.applyConstraints=()=>new Promise(()=>{});}const timer=setInterval(()=>{if(!stream.active){clearInterval(timer);return;}ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1,1);track.requestFrame();},50);return stream;};
    navigator.mediaDevices.getUserMedia=window.syntheticCamera;
    window.mountCamera=(props={})=>root.render(React.createElement(CameraCaptureFlow,{open:true,onSave:p=>{window.cameraResults.push(p);root.render(null)},onClose:()=>root.render(null),...props}));
    window.mountProcessor=(props={})=>root.render(React.createElement(CameraShotProcessor,{frame:frame(),onResult:r=>{window.cameraFrames.push(r);root.render(null)},onCancel:()=>root.render(null),...props}));
    window.unmountCamera=()=>root.render(null);
    function FileHarness({replacement=false,maxFileBytes=10485760}){const [pages,setPages]=React.useState(replacement?[{id:'original-first',name:'first.jpg',src:frame().photo.src},{id:'original-second',name:'second.jpg',src:frame().photo.src}]:[]);window.cameraFilePages=pages;return React.createElement(PageEditor,{pages:replacement?[pages[1]]:pages,onChange:next=>setPages(replacement?[pages[0],next[0]]:next),singleReplacement:replacement,maxPages:2,maxFileBytes});}
    window.mountFiles=(props={})=>root.render(React.createElement(FileHarness,{key:JSON.stringify(props),...props}));
    const start=performance.now();window.mlResult=await detectDocumentQuad(canvas,true);window.mlResult.ms=Math.round(performance.now()-start);
    window.detectSyntheticPaper=async(color)=>{window.paintPaper(color);const result=await detectDocumentQuad(canvas,true);return {...result,edges:result.quad?countSupportedEdges(ctx.getImageData(0,0,900,1200).data,900,1200,result.quad):0};};
  })()`);
  const result = await b.evaluate("window.mlResult");
  assert.equal(result.engine, "ml");
  assert.ok(result.quad.topLeft.x > 0.05 && result.quad.topLeft.x < 0.17);
  assert.ok(
    result.quad.bottomRight.x > 0.83 && result.quad.bottomRight.x < 0.95,
  );
  console.log("White background / pale-yellow paper actual ML:", result);
  await b.evaluate("window.mountProcessor()");
  await b.waitFor("window.cameraFrames.length === 1");
  assert.equal(await b.evaluate("window.cameraFrames[0].report.passed"), true);
  assert.equal(
    await b.evaluate(
      "window.cameraFrames[0].photo.src.startsWith('data:image/jpeg')",
    ),
    true,
  );

  // With no visible borders, preserve the entire original and require confirmation.
  await b.evaluate("window.paintPaper('#ffffff');window.mountProcessor()");
  await b.waitFor("window.cameraFrames.length === 2");
  assert.equal(await b.evaluate("window.cameraFrames[1].quad"), null);
  assert.equal(
    await b.evaluate(
      "window.cameraFrames[1].report.issues.includes('unverified-crop')",
    ),
    true,
  );
  assert.deepEqual(
    await b.evaluate(
      `(async()=>{const img=new Image();img.src=window.cameraFrames[1].photo.src;await img.decode();return [img.width,img.height]})()`,
    ),
    [900, 1200],
  );
  await noEditing();
  const faintPaper = await b.evaluate("window.detectSyntheticPaper('#fafafa')");
  console.log("Faint white paper actual ML:", faintPaper);
  assert.equal(faintPaper.edges, 4);
  assert.ok(faintPaper.quad.bottomRight.x > 0.85);
  await b.evaluate("window.mountProcessor()");
  await b.waitFor("window.cameraFrames.length === 3");
  assert.ok(await b.evaluate("window.cameraFrames[2].quad !== null"));
  assert.ok(
    await b.evaluate(
      `(async()=>{const img=new Image();img.src=window.cameraFrames[2].photo.src;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);return x.getImageData(Math.round(c.width*.5),Math.round(c.height*.02),1,1).data[0] >= 240;})()`,
    ),
  );

  // Optional autofocus may never resolve on a device; it must not disable the shutter.
  await b.evaluate(
    "window.paintPaper();window.slowFocus=true;window.shutterStarted=performance.now();window.mountCamera({itemLabel:'답장',retakePageNumber:2})",
  );
  await b.waitFor(
    "!!document.querySelector('.camera-shutter-btn:not(:disabled)')",
    3000,
  );
  console.log(
    "Shutter ready despite unresolved autofocus (ms):",
    await b.evaluate("Math.round(performance.now()-window.shutterStarted)"),
  );
  await b.click("자동");
  await b.evaluate("document.querySelector('.camera-shutter-btn').click()");
  await confirmPhoto();
  await b.screenshot("/tmp/ongi-camera-simple-review.png");
  await b.click("이 사진으로 바꾸기");
  await b.waitFor("window.cameraResults.length === 1");
  assert.equal(await b.evaluate("window.cameraResults[0].length"), 1);
  await b.waitFor(
    "window.cameraStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))",
  );

  // A stalled model still permits manual capture and returns original + warning promptly.
  await b.evaluate(
    "window.releaseDetector();window.NativeWorker=window.Worker;window.Worker=class{postMessage(){}terminate(){}};window.mountCamera({itemLabel:'답장',retakePageNumber:2})",
  );
  await b.waitFor(
    "!!document.querySelector('.camera-shutter-btn:not(:disabled)')",
  );
  assert.equal(
    await b.evaluate(
      "document.querySelector('.camera-engine-label').textContent.includes('셔터로 바로 촬영 가능')",
    ),
    true,
  );
  await b.click("자동");
  await b.evaluate(
    "window.manualShotAt=performance.now();document.querySelector('.camera-shutter-btn').click()",
  );
  await b.waitFor(
    "document.body.textContent.includes('원본 전체를 유지했어요')",
    4000,
  );
  assert.ok(await b.evaluate("performance.now()-window.manualShotAt < 3000"));
  await noEditing();
  await b.click("다시 찍기");
  await b.evaluate(
    "window.unmountCamera();window.releaseDetector();window.Worker=window.NativeWorker;window.slowFocus=false",
  );
  await b.waitFor(
    "window.cameraStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))",
  );

  // Volunteer-style multi-page grouping still returns one letter with two pages.
  await b.evaluate("window.mountCamera({itemLabel:'편지'})");
  await b.waitFor(
    "!!document.querySelector('.camera-shutter-btn:not(:disabled)')",
  );
  await b.click("자동");
  await b.evaluate("document.querySelector('.camera-shutter-btn').click()");
  await confirmPhoto();
  await b.click("있어요 · 2번째 장 이어 찍기");
  await b.waitFor(
    "!!document.querySelector('.camera-shutter-btn:not(:disabled)')",
  );
  await b.evaluate("document.querySelector('.camera-shutter-btn').click()");
  await b.waitFor(
    "document.body.textContent.includes('이 사연자의 편지 저장 (2장)') || document.body.textContent.includes('확인했어요 · 이 사진 사용')",
  );
  if (
    await b.evaluate(
      "document.body.textContent.includes('확인했어요 · 이 사진 사용')",
    )
  )
    await b.click("확인했어요 · 이 사진 사용");
  await noEditing();
  await b.click("없어요 · 이 사연자의 편지 저장 (2장)");
  await b.waitFor("window.cameraResults.length === 2");
  assert.equal(await b.evaluate("window.cameraResults[1].length"), 2);

  // Permission-denied fallback and shared file processing remain available.
  await b.evaluate(
    "navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Synthetic denial','NotAllowedError')};window.mountCamera({onFallbackToFile:()=>{window.fileFallbackCalled=true;window.unmountCamera()}})",
  );
  await b.waitFor(
    "document.body.textContent.includes('카메라를 열 수 없어요')",
  );
  await b.click("파일로 등록하기");
  await b.waitFor(
    "window.fileFallbackCalled === true && !document.querySelector('.camera-viewfinder')",
  );
  await b.evaluate("window.mountFiles()");
  await b.waitFor("!!document.querySelector('.page-editor input[type=file]')");
  await selectFile();
  await b.waitFor(
    "window.cameraFilePages?.length === 1 || document.body.textContent.includes('확인했어요 · 이 사진 사용')",
  );
  await noEditing();
  if (await b.evaluate("window.cameraFilePages.length === 0"))
    await b.click("확인했어요 · 이 사진 사용");
  await b.waitFor("window.cameraFilePages?.length === 1");
  assert.equal(
    await b.evaluate(
      "window.cameraFilePages[0].src.startsWith('data:image/jpeg')",
    ),
    true,
  );
  await b.evaluate("window.unmountCamera()");
  await b.evaluate("window.mountFiles({replacement:true})");
  await b.waitFor(
    "window.cameraFilePages?.length === 2 && !!document.querySelector('.page-editor input[type=file]')",
  );
  assert.equal(
    await b.evaluate(
      "document.querySelector('.page-editor input[type=file]').multiple",
    ),
    false,
  );
  await selectFile();
  const replaced = "window.cameraFilePages?.[1]?.id !== 'original-second'";
  await b.waitFor(
    replaced +
      " || document.body.textContent.includes('확인했어요 · 이 사진 사용')",
  );
  if (await b.evaluate("window.cameraFilePages?.[1]?.id === 'original-second'"))
    await b.click("확인했어요 · 이 사진 사용");
  await b.waitFor(replaced);
  assert.equal(
    await b.evaluate("window.cameraFilePages[0].id"),
    "original-first",
  );
  assert.equal(await b.evaluate("window.cameraFilePages.length"), 2);

  // The PageEditor wrapper must enforce its limit after PNG -> JPEG conversion too.
  await b.evaluate("window.unmountCamera()");
  await b.evaluate(
    `(async()=>{const c=window.cameraSource;c.width=c.height=600;const x=c.getContext('2d');for(let y=0;y<600;y+=5)for(let col=0;col<600;col+=5){x.fillStyle=((col+y)/5)%2?'#333':'#ddd';x.fillRect(col,y,5,5);}const blob=await(await fetch(c.toDataURL('image/png'))).blob();window.mountFiles({maxFileBytes:blob.size+100});})()`,
  );
  await b.waitFor("!!document.querySelector('.page-editor input[type=file]')");
  await selectFile();
  await b.waitFor(
    "document.body.textContent.includes('사진 용량이 서버의 제한을 넘었어요')",
  );
  assert.equal(await b.evaluate("window.cameraFilePages.length"), 0);

  await b.evaluate("window.unmountCamera()");
  await b.evaluate("window.mountProcessor({maxFileBytes:10})");
  await b.waitFor(
    "document.body.textContent.includes('사진 용량이 서버의 제한을 넘었어요')",
  );
  assert.equal(await b.evaluate("window.cameraFrames.length"), 3);
  await noEditing();
  await b.evaluate("window.unmountCamera()");
  const marker = await b.evaluate(
    "JSON.parse(localStorage.getItem('ongi.prototype.v1'))",
  );
  assert.equal(marker.encrypted, true);
  assert.equal(JSON.stringify(marker).includes("data:image"), false);
  assert.equal(
    b.requests.some(
      (url) => url.includes("cdn.jsdelivr.net") || url.includes("unpkg.com"),
    ),
    false,
  );
  assert.deepEqual(b.errors, []);
  console.log(
    "Camera PASS: immediate shutter with stalled autofocus/model, bounded still detection, no zoom/corner editor, uncertain original preserved, single-page retake, file fallback, JPEG, released tracks, same-origin ML.",
  );
} catch (error) {
  console.error("Browser errors:", b.errors);
  console.error(await b.evaluate("document.body.innerText.slice(-1000)"));
  throw error;
} finally {
  b.close();
}
