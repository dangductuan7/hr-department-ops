const {chromium}=require('playwright');const Q=__dirname;const R=[];const ok=(n,c,d='')=>R.push(`${c?'ĐẠT ':'LỖI '} | ${n}${d?' | '+d:''}`);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript({path:Q+'/seed.js'});await p.addInitScript({path:Q+'/mock.js'});
await p.goto('http://localhost:8766/index.html');await p.evaluate(()=>sessionStorage.clear());await p.reload();await p.waitForTimeout(1500);
const db=()=>p.evaluate(()=>window.__db);const nav=async t=>{await p.keyboard.press('Escape');await p.locator('aside').getByText(t,{exact:true}).first().click();await p.waitForTimeout(400)};
await nav('Ứng viên & Phân tích CV');
// 1. Bố cục
const chip=await p.getByRole('button',{name:'Thư mục trên máy tính',exact:true}).boundingBox();const pick=await p.getByRole('button',{name:'Chọn thư mục CV'}).boundingBox();
const gd=await p.getByRole('button',{name:'Nhập CV',exact:true}).boundingBox();
ok('Bố cục: nút "Chọn thư mục CV" nằm dưới hàng chọn nguồn',pick.y>chip.y+10&&pick.y>gd.y+10,`nguồn y=${Math.round(chip.y)}, chọn thư mục y=${Math.round(pick.y)}`);
await p.getByRole('button',{name:'Google Drive',exact:true}).click();await p.waitForTimeout(200);
const link=await p.getByLabel('Đường dẫn thư mục chứa CV').boundingBox();ok('Bố cục: ô dán đường dẫn Drive cùng hàng vị trí với nút chọn thư mục',Math.abs(link.y-pick.y)<12,`drive y=${Math.round(link.y)}`);
await p.getByRole('button',{name:'Thư mục trên máy tính',exact:true}).click();await p.waitForTimeout(200);
// 2. CV không có JD phù hợp
const d0=await db();
await p.locator('input[aria-label="Chọn thư mục CV trên máy tính"]').setInputFiles(Q+'/CVs');await p.waitForTimeout(400);
await p.getByRole('button',{name:'Nhập CV',exact:true}).click();await p.waitForTimeout(4000);
const msg=(await p.locator('main').innerText()).match(/Kết quả:[^\n]*/)?.[0];
const d1=await db();const nc=Object.entries(d1).filter(([k])=>k.startsWith('cands/')&&!d0[k]);
ok('Nhập CV: 2 CV chấm, 1 CV chưa đánh giá, 1 tệp bỏ qua',nc.length===3&&/2 CV đã chấm/.test(msg)&&/1 CV chưa đánh giá/.test(msg),msg);
const pend=nc.find(([k,v])=>v.unscored);ok('CV chưa có JD: vẫn vào danh sách, đánh dấu chưa đánh giá',!!pend&&pend[1].recommendation==='Chưa đánh giá'&&pend[1].jobId===''&&pend[1].benchmarkScore===0,pend&&pend[1].fullName);
ok('CV chưa có JD: ghi chú "Chưa đánh giá"',pend&&/^Chưa đánh giá/.test(pend[1].notes),pend&&pend[1].notes.slice(0,60));
const t=await p.locator('main').innerText();ok('Danh sách hiển thị nhãn "Chưa đánh giá"',t.includes('Chưa đánh giá'));
await p.locator('main select').filter({has:p.locator('option[value="unscored"]')}).selectOption('unscored');await p.waitForTimeout(300);
const rows=await p.locator('main tbody tr').count();ok('Bộ lọc "Chưa đánh giá" ra đúng 1 hồ sơ',rows===1,rows+' dòng');
// 3. Chấm lại khi có JD phù hợp
await p.evaluate(()=>window.__pickAll=true);await p.getByRole('button',{name:'Nhập CV',exact:true}).click();await p.waitForTimeout(3000);
const d2=await db();const after=d2[pend[0]];ok('Bấm "Nhập CV" lại khi đã có JD: CV chưa đánh giá được chấm, giữ nguyên mã',after&&!after.unscored&&after.jobId==='JD-1'&&after.benchmarkScore>0,after&&`${pend[0]} ${after.jobId} ${after.benchmarkScore}`);
ok('Chấm lại không tạo hồ sơ trùng',Object.keys(d2).filter(k=>k.startsWith('cands/')).length===Object.keys(d1).filter(k=>k.startsWith('cands/')).length);
// 4. Báo cáo không tính CV chưa đánh giá vào điểm TB
await p.evaluate(()=>window.__pickAll=false);
// 5. Nhập JD từ thư mục
await nav('Thư viện & Tạo JD');
ok('Thư viện JD có khung "Nhập JD từ thư mục trên máy tính"',await p.getByText('Nhập JD từ thư mục trên máy tính').isVisible());
await p.locator('input[aria-label="Chọn thư mục JD trên máy tính"]').setInputFiles(Q+'/JDs');await p.waitForTimeout(400);
await p.getByRole('button',{name:'Nhập JD',exact:true}).click();await p.waitForTimeout(3000);
const d3=await db();const nj=Object.entries(d3).filter(([k])=>k.startsWith('jobs/')&&!d0[k]);
ok('Nhập JD: 2 JD mới, mã JD-7, JD-8',nj.length===2&&nj.map(([k])=>k).sort().join()==='jobs/JD-7,jobs/JD-8',nj.map(([k,v])=>k+' '+v.title).join('; '));
ok('JD nhập: có mã tệp để chống trùng, không lưu nội dung tệp',nj.every(([k,v])=>/^local:[0-9a-f]{24}$/.test(v.sourceKey)&&!JSON.stringify(v).includes('cẩn thận trung thực')));
await p.getByRole('button',{name:'Nhập JD',exact:true}).click();await p.waitForTimeout(1500);
ok('Nhập JD lần nữa không trùng',Object.keys(await db()).filter(k=>k.startsWith('jobs/')).length===Object.keys(d3).filter(k=>k.startsWith('jobs/')).length,(await p.locator('main').innerText()).match(/Không có JD mới[^\n]*/)?.[0]);
await p.getByRole('button',{name:'Google Drive',exact:true}).click();await p.waitForTimeout(200);ok('Thư viện JD: chuyển sang Google Drive có ô dán đường dẫn',await p.getByLabel('Đường dẫn thư mục chứa JD').isVisible());
ok('Không lỗi trang',errs.length===0,errs.join('|'));console.log(R.join('\n'));await b.close()})();
