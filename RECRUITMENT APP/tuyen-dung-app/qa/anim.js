const {chromium}=require('playwright');const Q=__dirname;const R=[];const ok=(n,c,d='')=>R.push(`${c?'ĐẠT ':'LỖI '} | ${n}${d?' | '+d:''}`);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript({path:Q+'/seed.js'});await p.addInitScript({path:Q+'/mock.js'});
await p.goto('http://localhost:8766/index.html');await p.evaluate(()=>sessionStorage.clear());await p.reload();await p.waitForTimeout(1500);
const anim=()=>p.evaluate(()=>document.getAnimations().map(a=>a.animationName||'').filter(Boolean));
await p.locator('aside').getByText('Thư viện & Tạo JD',{exact:true}).click();await p.waitForTimeout(60);
const a1=await anim();ok('Chuyển thẻ: có hiệu ứng trang và khối',a1.includes('appFadeUp'),[...new Set(a1)].join(','));
await p.screenshot({path:Q+'/anim_mid.png'});await p.waitForTimeout(900);
const left=await p.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').length);ok('Hiệu ứng kết thúc sau chưa tới 1 giây',left===0,left+' đang chạy');
const tr=await p.evaluate(()=>getComputedStyle(document.querySelector('.anim-page')).transform);ok('Sau hiệu ứng trang không còn transform (không làm lệch cửa sổ con)',tr==='none',tr);
// Nút
const btn=p.getByRole('button',{name:'Tạo JD Mới Bằng AI'});await btn.hover();await p.waitForTimeout(300);
const t=await btn.evaluate(e=>getComputedStyle(e).transform);ok('Rê chuột vào nút: nút nhô lên',t!=='none',t);
// Cửa sổ con
await p.locator('aside').getByText('Ứng viên & Phân tích CV',{exact:true}).click();await p.waitForTimeout(150);
await p.locator('main').getByRole('button',{name:'Chi tiết'}).first().click();await p.waitForTimeout(40);
const a2=await anim();ok('Mở cửa sổ con: có hiệu ứng nền mờ và phóng khung',a2.includes('appScaleIn')&&a2.includes('appFadeIn'));
await p.waitForTimeout(600);
const box=await p.evaluate(()=>{const m=[...document.querySelectorAll('main .fixed.inset-0')].pop();const r=m.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
ok('Cửa sổ con phủ đúng toàn màn hình',box[0]===0&&box[1]===0&&box[2]===1440&&box[3]===1000,box.join(','));
await p.screenshot({path:Q+'/anim_modal.png'});
// Thông báo
await p.keyboard.press('Escape');await p.evaluate(()=>alert('Thử thông báo'));await p.waitForTimeout(50);
ok('Thông báo nổi có hiệu ứng trượt vào',(await anim()).includes('appToastIn'));
// Giảm chuyển động
const p2=await b.newPage({viewport:{width:1200,height:800},reducedMotion:'reduce'});await p2.addInitScript({path:Q+'/seed.js'});await p2.addInitScript({path:Q+'/mock.js'});
await p2.goto('http://localhost:8766/index.html');await p2.waitForTimeout(1200);await p2.locator('aside').getByText('Thư viện & Tạo JD',{exact:true}).click();await p2.waitForTimeout(80);
const run2=await p2.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running'&&a.animationName).length);ok('Bật "giảm chuyển động": không còn hiệu ứng',run2===0,run2+'');
ok('Không lỗi trang',errs.length===0,errs.join('|'));console.log(R.join('\n'));await b.close()})();
