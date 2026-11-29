const {chromium}=require('playwright');const Q=__dirname;(async()=>{const b=await chromium.launch();const out=[];
const TABS=['Tổng quan & Pipeline','Thư viện & Tạo JD','Soạn tin & Banner Studio','Kênh đăng tin kết nối','Hòm thư HR & Quét Email','Ứng viên & Phân tích CV','Báo cáo & Phân tích','Cài đặt'];
for(const w of [360,768,1024,1440,1920]){const p=await b.newPage({viewport:{width:w,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript({path:Q+'/seed.js'});await p.addInitScript({path:Q+'/mock.js'});await p.goto('http://localhost:8766/index.html');await p.evaluate(()=>sessionStorage.clear());await p.reload();await p.waitForTimeout(1200);
for(const t of TABS){ if(w<1024){await p.locator('header button').first().click();await p.waitForTimeout(350);} await p.locator('aside').getByText(t,{exact:true}).first().click();await p.waitForTimeout(500);
 const ov=await p.evaluate(()=>{const m=document.querySelector('main');return Math.max(document.documentElement.scrollWidth-innerWidth,m?m.scrollWidth-m.clientWidth:0)});if(ov>2)out.push(`${w}px ${t}: tràn ngang ${ov}px`);}
if(errs.length)out.push(w+'px lỗi: '+errs.join('|'));await p.close();}
console.log(out.join('\n')||'Không tràn ngang ở 360, 768, 1024, 1440, 1920 px');await b.close()})();
