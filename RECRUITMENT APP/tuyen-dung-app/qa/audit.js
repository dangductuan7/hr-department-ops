// Bấm từng nút (2 tầng) trên trạng thái dữ liệu mới mỗi lần; ghi lỗi, thao tác ghi dữ liệu, tệp tải xuống
const {chromium}=require('playwright');const Q=__dirname;const fs=require('fs');
const TABS=['Tổng quan & Pipeline','Thư viện & Tạo JD','Soạn tin & Banner Studio','Kênh đăng tin kết nối','Hòm thư HR & Quét Email','Ứng viên & Phân tích CV','Báo cáo & Phân tích','Cài đặt'];
const ADMIN=['Hồ sơ & nơi lưu dữ liệu','Kênh','Sơ Đồ Tổ Chức','Kho Dữ Liệu CV','Phòng Ban & Quy Tắc','Cấu Hình Benchmark','Danh Bạ Liên Hệ'];
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:1000}});const p=await ctx.newPage();
let errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/favicon|Failed to load resource|fonts/.test(m.text()))errs.push('C:'+m.text().slice(0,160))});
p.on('filechooser',()=>{});
await p.addInitScript({path:Q+'/seed.js'});await p.addInitScript({path:Q+'/mock.js'});
const rows=[];let total=0;
async function fresh(tab,sub){
  await p.goto('about:blank');await p.goto('http://localhost:8766/index.html');await p.evaluate(()=>sessionStorage.clear());await p.reload();
  await p.getByText('Tổng quan & Pipeline').first().waitFor({timeout:8000});
  await p.locator('aside').getByText(tab,{exact:true}).first().click({timeout:3000});await p.waitForTimeout(300);
  if(sub){await p.locator('main button').filter({hasText:sub}).first().click({timeout:2000});await p.waitForTimeout(200);}
}
const label=async(btn)=>((await btn.innerText().catch(()=>''))||(await btn.getAttribute('title'))||(await btn.getAttribute('aria-label'))||'(biểu tượng)').replace(/\s+/g,' ').trim().slice(0,60);
const state=()=>p.evaluate(()=>({log:window.__log.length,saved:(window.__saved||[]).length,ai:(window.__ai||[]).length}));
async function measure(where,lab,fn){
  const e0=errs.length;const s0=await state();
  let ok=true,why='';try{await fn();await p.waitForTimeout(600);}catch(e){ok=false;why=e.message.split('\n')[0].slice(0,80)}
  const s1=await state().catch(()=>s0);const logs=await p.evaluate(n=>window.__log.slice(n),s0.log).catch(()=>[]);
  rows.push({where,label:lab,ok,why,errors:errs.slice(e0),writes:logs,saved:s1.saved-s0.saved,ai:s1.ai-s0.ai});total++;
}
async function audit(tab,sub){
  await fresh(tab,sub);
  const n=await p.locator('main button:visible').count();
  const base=await p.locator('button:visible').evaluateAll(bs=>bs.map(b=>(b.innerText||b.title||b.getAttribute('aria-label')||'').trim()));
  const seen=new Set();
  for(let i=0;i<n;i++){
    await fresh(tab,sub);const btn=p.locator('main button:visible').nth(i);if(!(await btn.count()))continue;
    const lab=await label(btn);
    await measure(tab+(sub?' / '+sub:''),lab,()=>btn.click({timeout:1500}));
    const after=await p.locator('button:visible').evaluateAll(bs=>bs.map(b=>(b.innerText||b.title||b.getAttribute('aria-label')||'').trim()));
    const news=[...new Set(after.filter(t=>t&&!base.includes(t)))].slice(0,30);
    for(const t of news){ if(seen.has(t))continue; seen.add(t);
      await fresh(tab,sub);const b1=p.locator('main button:visible').nth(i);if(!(await b1.count()))continue;
      try{await b1.click({timeout:1500});await p.waitForTimeout(400);}catch{continue}
      const b2=p.locator('button:visible').filter({hasText:t}).first();
      await measure(tab+(sub?' / '+sub:''),lab+' → '+t.replace(/\s+/g,' ').slice(0,50),()=>b2.click({timeout:1500}));
    }
  }
}
for(const t of TABS) await audit(t);
for(const s of ADMIN) await audit('Cài đặt',s);
fs.writeFileSync(Q+'/audit.json',JSON.stringify(rows,null,1));
console.log('TOTAL',total,'errors',rows.filter(r=>r.errors.length).length,'blocked',rows.filter(r=>!r.ok).length);await b.close()})();
