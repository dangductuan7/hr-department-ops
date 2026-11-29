const {chromium}=require('playwright');const Q=__dirname;const R=[];const ok=(n,c,d='')=>R.push(`${c?'ĐẠT ':'LỖI '} | ${n}${d?' | '+d:''}`);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript({path:Q+'/seed.js'});await p.addInitScript({path:Q+'/mock.js'});
await p.goto('http://localhost:8766/index.html');await p.evaluate(()=>sessionStorage.clear());await p.reload();await p.waitForTimeout(1500);
await p.locator('aside').getByText('Ứng viên & Phân tích CV',{exact:true}).click();await p.waitForTimeout(400);
const openDetail=async(name)=>{await p.keyboard.press('Escape');await p.locator('aside').getByText('Ứng viên & Phân tích CV',{exact:true}).click();await p.waitForTimeout(300);
 const row=p.locator('main tbody tr').filter({hasText:name}).first();await row.getByRole('button',{name:'Chi tiết'}).click();await p.waitForTimeout(400)};
// a. ứng viên mẫu, không có tệp
await openDetail('Ứng viên Thử 1');
const btn=p.getByRole('button',{name:'Xem CV chi tiết'});ok('Popup chi tiết có nút "Xem CV chi tiết"',await btn.isVisible());
const nb=await p.getByRole('heading',{name:'Ứng viên Thử 1'}).boundingBox();const bb=await btn.boundingBox();ok('Nút nằm ngay dưới tên ứng viên',bb.y>nb.y&&bb.y-nb.y<70,`tên y=${Math.round(nb.y)}, nút y=${Math.round(bb.y)}`);
await btn.click();await p.waitForTimeout(500);const dlg=p.getByRole('dialog',{name:'Xem CV chi tiết'});
ok('Mở cửa sổ xem CV',await dlg.isVisible());ok('Chưa có tệp: hướng dẫn chọn lại tệp',(await dlg.innerText()).includes('không lưu tệp CV gốc'));
await dlg.getByLabel('Chọn tệp CV để xem').setInputFiles(Q+'/cv-moi.txt');await p.waitForTimeout(600);
const t1=await dlg.innerText();ok('Chọn tệp: hiển thị nội dung CV',t1.includes('NGUYỄN VĂN MỚI'));ok('Cảnh báo khi tên tệp khác tệp đã nhập',t1.includes('khác tên tệp đã nhập'));
await dlg.getByRole('button',{name:'Đóng'}).click();await p.waitForTimeout(300);ok('Đóng cửa sổ xem CV',!(await dlg.count()));
// b. CV nhập từ thư mục: mở được ngay trong phiên
await p.keyboard.press('Escape');await p.locator('aside').getByText('Ứng viên & Phân tích CV',{exact:true}).click();await p.waitForTimeout(400);
await p.locator('input[aria-label="Chọn thư mục CV trên máy tính"]').setInputFiles(Q+'/CVs2');await p.waitForTimeout(400);
await p.getByRole('button',{name:'Nhập CV',exact:true}).click();await p.waitForTimeout(4000);
const d=await p.evaluate(()=>window.__db);const pdfC=Object.values(d).find(v=>v.resumeFileName==='cv-tran-pdf.pdf');const txtC=Object.values(d).find(v=>v.resumeFileName==='cv-pham-van.txt');
await openDetail(txtC._id);await p.getByRole('button',{name:'Xem CV chi tiết'}).click();await p.waitForTimeout(800);
ok('CV nhập từ thư mục (TXT): mở ngay, không cần chọn lại',(await p.getByRole('dialog',{name:'Xem CV chi tiết'}).innerText()).includes('Phạm Văn Gốc'));
await p.getByRole('dialog',{name:'Xem CV chi tiết'}).getByRole('button',{name:'Đóng'}).click();
if(pdfC){await openDetail(pdfC._id);await p.getByRole('button',{name:'Xem CV chi tiết'}).click();await p.waitForTimeout(2000);
 const n=await p.getByRole('dialog',{name:'Xem CV chi tiết'}).locator('canvas').count();ok('CV PDF: hiển thị trang PDF',n===1,n+' trang');
 await p.getByRole('dialog',{name:'Xem CV chi tiết'}).getByRole('button',{name:'Đóng'}).click();} else ok('CV PDF được nhập',false);
// c. CV từ Google Drive
await p.keyboard.press('Escape');await p.locator('aside').getByText('Ứng viên & Phân tích CV',{exact:true}).click();await p.waitForTimeout(400);
await p.getByRole('button',{name:'Google Drive',exact:true}).click();await p.getByLabel('Đường dẫn thư mục chứa CV').fill('https://drive.google.com/drive/folders/ROOTFOLDER1234');await p.getByRole('button',{name:'Lưu thư mục'}).click();
await p.getByRole('button',{name:'Nhập CV',exact:true}).click();await p.waitForTimeout(3500);
const dc=Object.values(await p.evaluate(()=>window.__db)).find(v=>v.driveFileId==='f-kt-1');
await openDetail(dc._id);await p.getByRole('button',{name:'Xem CV chi tiết'}).click();await p.waitForTimeout(800);
ok('CV từ Google Drive: đọc nội dung qua kết nối Drive',(await p.getByRole('dialog',{name:'Xem CV chi tiết'}).innerText()).includes('Lê Văn Drive'));
ok('Không lưu nội dung CV vào cơ sở dữ liệu',!JSON.stringify(await p.evaluate(()=>window.__db)).includes('NGUYỄN VĂN MỚI\\nEmail'));
ok('Không lỗi trang',errs.length===0,errs.join('|'));console.log(R.join('\n'));await b.close()})();
