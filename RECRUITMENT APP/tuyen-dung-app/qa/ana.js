const {chromium}=require('playwright');const Q=__dirname;const fs=require('fs');const XLSX=require('/home/user/hr-department-ops/RECRUITMENT APP/lea-os/node_modules/xlsx');
const E=JSON.parse(fs.readFileSync(Q+'/expected.json'));const R=[];const ok=(n,c,d='')=>R.push(`${c?'ĐẠT ':'LỖI '} | ${n}${d?' | '+d:''}`);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript({path:Q+'/seed.js'});await p.addInitScript({path:Q+'/mock.js'});
await p.goto('http://localhost:8766/index.html');await p.evaluate(()=>sessionStorage.clear());await p.reload();await p.waitForTimeout(1500);
await p.locator('aside').getByText('Báo cáo & Phân tích',{exact:true}).click();await p.waitForTimeout(1200);
const card=async(title)=>{const t=await p.locator('main').innerText();const i=t.indexOf(title);return t.slice(i,i+220).replace(/\s+/g,' ')};
const labels={'7d':'7 ngày','30d':'30 ngày','quarter':'Quý này','year':'Cả năm'};
for(const [r,l] of Object.entries(labels)){
 await p.getByRole('button',{name:l,exact:true}).click();await p.waitForTimeout(500);const e=E[r];
 const a=await card('Tổng hồ sơ tiếp nhận');ok(`[${l}] Tổng hồ sơ = ${e.n}`,new RegExp('Tổng hồ sơ tiếp nhận '+e.n+'\\b').test(a),a.slice(0,60));
 const q=await card('Đạt chuẩn (≥');ok(`[${l}] Đạt chuẩn = ${e.qpct}% (${e.q})`,q.includes(e.qpct+'%')&&q.includes('('+e.q+' ứng viên)'),q.slice(0,60));
 const v=await card('Điểm đánh giá trung bình');const m=v.match(/trung bình ([0-9.]+)/);ok(`[${l}] Điểm TB ≈ ${e.avg}`,m&&Math.abs(+m[1]-e.avg)<=0.1,v.slice(0,50));
 const o=await card('Tỷ lệ đề nghị việc');ok(`[${l}] Tỷ lệ đề nghị việc = ${e.ofpct}% (${e.of}/${e.n})`,o.includes(e.ofpct+'%')&&o.includes(`(${e.of}/${e.n} hồ sơ)`),o.slice(0,60));
}
const t=await p.locator('main').innerText();ok('Báo hồ sơ thiếu ngày ứng tuyển (1)',t.includes('1 hồ sơ không có ngày ứng tuyển'));
ok('Biểu đồ lương: 4 JD có khoảng lương, bỏ 2 JD ("Thỏa thuận", "Từ 15 triệu")',t.includes('4 vị trí có khoảng lương')&&t.includes('Không gồm 2 JD'),(t.match(/[0-9]+ vị trí có khoảng lương/)||[''])[0]);
ok('Biểu đồ lương: đọc đúng "20.000.000 - 30.000.000" thành 20–30',t.includes('20–30'));
ok('Biểu đồ lương: đọc đúng "25-40tr" thành 25–40',t.includes('25–40'));
// Nguồn hồ sơ (Cả năm): 3 nguồn
['Tải File Trực Tiếp','Google Drive','Email Tự Động Quét'].forEach(s=>ok('Biểu đồ nguồn có "'+s+'"',t.includes(s)));
// Xuất Excel
await p.getByRole('button',{name:/Xuất Excel/}).click();await p.waitForTimeout(1500);
const x=await p.evaluate(async()=>{const d=window.__savedData||{};const k=Object.keys(d).find(n=>n.endsWith('.xlsx'));if(!k)return null;const buf=await new Response(d[k]).arrayBuffer();return {k,b64:btoa(String.fromCharCode(...new Uint8Array(buf)))}});
if(!x) ok('Xuất Excel tạo tệp',false); else {
 const wb=XLSX.read(Buffer.from(x.b64,'base64'));ok('Xuất Excel tạo tệp '+x.k+' ('+wb.SheetNames.join(', ')+')',true);
 const s1=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);const s2=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[1]]);
 const sum=s1.reduce((a,r)=>a+(r['Tổng Số CV Nộp']||0),0);ok('Excel sheet JD: tổng CV = '+E.year.n+' (Cả năm)',sum===E.year.n,'được '+sum);
 ok('Excel sheet ứng viên: '+E.year.n+' dòng',s2.length===E.year.n,'được '+s2.length);
 ok('Excel: không còn cột "Thời Gian Tuyển TB", "Chỉ Tiêu"',!Object.keys(s1[0]||{}).some(k=>/Thời Gian|Chỉ Tiêu/.test(k)),Object.keys(s1[0]||{}).join(','));
}
// Xuất CSV
await p.getByRole('button',{name:'Xuất CSV'}).click();await p.waitForTimeout(1500);
const csv=await p.evaluate(async()=>{const d=window.__savedData||{};const k=Object.keys(d).find(n=>n.endsWith('.csv'));return k?{k,t:await new Response(d[k]).text()}:null});
if(!csv) ok('Xuất CSV tạo tệp',false); else { const lines=csv.t.trim().split('\n');ok('Xuất CSV: 1 dòng tiêu đề + 6 JD',lines.length===7,lines.length+' dòng');
 ok('CSV: không còn "14 ngày"',!csv.t.includes('14 ngày')); }
ok('Không lỗi trang',errs.length===0,errs.join('|'));
fs.writeFileSync(Q+'/ana.txt',R.join('\n'));console.log(R.join('\n'));await b.close()})();
