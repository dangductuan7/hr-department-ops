const {chromium}=require('playwright');const Q=__dirname;const fs=require('fs');
const R=[];const ok=(name,cond,detail='')=>{R.push(`${cond?'ĐẠT ':'LỖI '} | ${name}${detail?' | '+detail:''}`)};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:1000}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('filechooser',()=>{});
await p.addInitScript({path:Q+'/seed.js'});await p.addInitScript({path:Q+'/mock.js'});
const db=()=>p.evaluate(()=>window.__db);
const nav=async t=>{await p.keyboard.press('Escape');await p.locator('aside').getByText(t,{exact:true}).first().click();await p.waitForTimeout(400)};
const step=async(name,fn)=>{try{await fn()}catch(e){ok(name,false,'không thực hiện được: '+e.message.split('\n')[0].slice(0,120))}};
await p.goto('http://localhost:8766/index.html');await p.evaluate(()=>sessionStorage.clear());await p.reload();await p.waitForTimeout(1500);
const d0=await db();
ok('Nạp dữ liệu ban đầu',Object.keys(d0).length===42,Object.keys(d0).length+' bản ghi');

// 1. Tổng quan: số liệu khớp dữ liệu
await step('Tổng quan',async()=>{const t=await p.locator('main').innerText();
 const cands=Object.keys(d0).filter(k=>k.startsWith('cands/')).length;
 ok('Tổng quan: tổng ứng viên',t.includes(String(cands)),'kỳ vọng '+cands);
 ok('Tổng quan: không còn "5 kênh" cố định',!t.includes('trên 5 kênh'));
 const side=await p.locator('aside').innerText();ok('Thanh bên: số trên "Kênh đăng tin" khớp số kênh (2)',/Kênh đăng tin kết nối\s*\n?\s*2\b/.test(side),side.match(/Kênh đăng tin kết nối\s*\n?\s*\S*/)?.[0]);
});

// 2. Tạo JD bằng AI
await step('Tạo JD bằng AI',async()=>{await nav('Thư viện & Tạo JD');await p.getByText('Tạo JD Mới Bằng AI').first().click();await p.waitForTimeout(300);
 await p.getByPlaceholder(/Senior DevOps Engineer/).fill('Chuyên viên Pháp chế');
 await p.locator('button[type=submit]').filter({hasText:/Soạn|Tạo/}).first().click();await p.waitForTimeout(1200);
 await p.getByRole('button',{name:/Lưu/}).first().click();await p.waitForTimeout(900);
 const d=await db();const nj=Object.entries(d).filter(([k])=>k.startsWith('jobs/')&&!d0[k]);
 ok('Tạo JD bằng AI: lưu 1 JD mới',nj.length===1,nj.map(([k,v])=>k+' '+v.title).join(';'));
 if(nj[0]) ok('JD mới: mã theo quy tắc (tiền tố JD-)',/^jobs\/JD-/.test(nj[0][0]),nj[0][0]);
});

// 3. Tải CV lên và chấm
await step('Tải CV',async()=>{await nav('Ứng viên & Phân tích CV');
 await p.locator('input[type=file]:not([webkitdirectory])').first().setInputFiles(Q+'/cv-moi.txt');await p.waitForTimeout(800);
 await p.getByText('Tiến Hành AI Đối Chiếu Phân Tích').click();await p.waitForTimeout(2500);
 const d=await db();const nc=Object.entries(d).filter(([k])=>k.startsWith('cands/')&&!d0[k]);
 ok('Tải CV: tạo 1 ứng viên',nc.length===1,nc.map(([k])=>k).join(';'));
 if(nc[0]){const [k,v]=nc[0];ok('Ứng viên mới: mã kế tiếp UV-1032',k==='cands/UV-1032',k);
  // điểm: dim 4,5,3,4,4 trọng số 30,25,15,15,15 => 4.1
  ok('Ứng viên mới: điểm tính đúng theo trọng số (4.1)',Math.abs(v.benchmarkScore-4.1)<0.05,'được '+v.benchmarkScore);
  ok('Ứng viên mới: không lưu toàn văn CV',!('rawCvText' in v));
  ok('Ứng viên mới: tên lấy từ CV',v.fullName==='Nguyễn Văn Mới',v.fullName);}
});

// 4. Đổi giai đoạn, ghi chú trong hồ sơ ứng viên
await step('Đổi giai đoạn',async()=>{await nav('Ứng viên & Phân tích CV');const pre=await db();
 const sel=p.locator('main select').filter({has:p.locator('option[value="Mới nhận"]')}).nth(1);
 const cur=await sel.inputValue();const target=cur==='Đã từ chối'?'Phỏng vấn':'Đã từ chối';
 await sel.selectOption(target);await p.waitForTimeout(800);
 const d=await db();const changed=Object.entries(d).filter(([k,v])=>k.startsWith('cands/')&&pre[k]&&pre[k].stage!==v.stage);
 ok('Đổi giai đoạn trong danh sách: ghi đúng 1 hồ sơ',changed.length===1&&changed[0][1].stage===target,changed.map(([k,v])=>k+': '+pre[k].stage+' → '+v.stage).join(';'));
});

// 5. Hòm thư: bóc tách 1 email
await step('Email',async()=>{await nav('Hòm thư HR & Quét Email');const n0=Object.keys(await db()).filter(k=>k.startsWith('cands/')).length;
 const btn=p.locator('main').getByRole('button',{name:'Nạp CV',exact:true}).first();await btn.click();await p.waitForTimeout(1500);
 const d=await db();const n1=Object.keys(d).filter(k=>k.startsWith('cands/')).length;
 ok('Hòm thư: bóc tách email tạo 1 ứng viên',n1===n0+1,n0+' → '+n1);
 const em=Object.entries(d).filter(([k,v])=>k.startsWith('emails/')&&v.status!=='Chưa bóc tách');ok('Hòm thư: email chuyển trạng thái đã nạp',em.length===1,em.map(([k,v])=>k+' '+v.status).join(';'));
});

// 6. Google Drive
await step('Drive',async()=>{await nav('Ứng viên & Phân tích CV');const n0=Object.keys(await db()).filter(k=>k.startsWith('cands/')).length;
 await p.getByRole('button',{name:'Google Drive',exact:true}).click();await p.waitForTimeout(300);await p.getByLabel('Đường dẫn thư mục chứa CV').fill('https://drive.google.com/drive/folders/ROOTFOLDER1234');await p.getByRole('button',{name:'Lưu thư mục'}).click();await p.waitForTimeout(500);
 await p.getByRole('button',{name:'Nhập CV',exact:true}).click();await p.waitForTimeout(4000);
 const d=await db();const n1=Object.keys(d).filter(k=>k.startsWith('cands/')).length;const msg=await p.locator('main').innerText();
 ok('Drive: nhập 2 CV đọc được, bỏ 1 CV không trích được chữ',n1===n0+2,n0+' → '+n1+' · '+(msg.match(/Đã cập nhật[^\n]*/)||[''])[0]);
 const dc=Object.values(d).filter(v=>v.driveFileId);ok('Drive: ghi mã tệp để không nhập trùng',dc.length===2);
 const kt=Object.values(d).find(v=>v.driveFileId==='f-kt-1');ok('Drive: CV trong thư mục "Kế toán tổng hợp" gán đúng JD',kt?.jobId==='JD-1',kt?.jobId);
 await p.getByRole('button',{name:'Nhập CV',exact:true}).click();await p.waitForTimeout(2500);
 const n2=Object.keys(await db()).filter(k=>k.startsWith('cands/')).length;ok('Drive: bấm lại không nhập trùng',n2===n1,n1+' → '+n2);
});

// 7. Kênh: thêm, sửa, xóa, đăng tin
await step('Kênh',async()=>{await nav('Kênh đăng tin kết nối');const t=await p.locator('main').innerText();
 ok('Kênh: hiển thị đúng 2 kênh',t.includes('TopCV')&&t.includes('Fanpage tuyển dụng'));
});

// 8. Cài đặt: hồ sơ
await step('Hồ sơ',async()=>{await nav('Cài đặt');await p.getByLabel('Họ và tên').fill('Người QA');await p.getByLabel('Đơn vị tuyển dụng').fill('Công ty Thử');await p.getByRole('button',{name:'Lưu hồ sơ'}).click();await p.waitForTimeout(800);
 const pr=(await db())['settings/profile'];ok('Cài đặt: lưu hồ sơ',pr?.fullName==='Người QA'&&pr?.organization==='Công ty Thử');
 await p.getByRole('button',{name:'Xuất bản sao lưu'}).click();await p.waitForTimeout(800);
 const saved=await p.evaluate(()=>window.__saved||[]);ok('Cài đặt: xuất bản sao lưu ra tệp',saved.some(f=>/sao-luu/.test(f)),saved.join(','));
});

// 9. Lưu bền: tải lại trang
await step('Tải lại',async()=>{const before=await db();await p.reload();await p.waitForTimeout(1500);
 const t=await p.locator('aside').innerText();const n=Object.keys(before).filter(k=>k.startsWith('cands/')).length;
 ok('Tải lại trang: số ứng viên giữ nguyên',t.includes(String(n)),'kỳ vọng '+n);
 await nav('Cài đặt');ok('Tải lại trang: hồ sơ giữ nguyên',(await p.getByLabel('Họ và tên').inputValue())==='Người QA');
});

// 10. ESC
await step('ESC',async()=>{await nav('Báo cáo & Phân tích');await p.keyboard.press('Escape');await p.waitForTimeout(300);ok('Phím ESC về Trang chủ',(await p.locator('header').innerText()).includes('Tổng'));});

ok('Không có lỗi trang trong cả kịch bản',errs.length===0,errs.join(' | ').slice(0,300));
fs.writeFileSync(Q+'/scen.txt',R.join('\n'));console.log(R.join('\n'));await b.close()})();
