(()=>{
const SEED = window.__SEED || {};
let store;
try{ store = JSON.parse(sessionStorage.getItem('__db')||'null'); }catch{}
if(!store){ store = JSON.parse(JSON.stringify(SEED)); }
window.__db = store; window.__log = [];
const save=()=>sessionStorage.setItem('__db',JSON.stringify(store));
const log=(op,p)=>window.__log.push(op+' '+p);
const snap=(p)=>({exists:p in store,id:p.split('/').pop(),data:()=>JSON.parse(JSON.stringify(store[p]))});
const db={doc:(p)=>({get:async()=>snap(p),set:async(d)=>{if(JSON.stringify(d).length>256*1024)throw Object.assign(new Error('doc too big'),{code:'invalid_argument'});store[p]=JSON.parse(JSON.stringify(d));log('set',p);save()},delete:async()=>{delete store[p];log('del',p);save()}}),
 collection:(c)=>({limit:()=>({get:async()=>{const docs=Object.keys(store).filter(k=>k.startsWith(c+'/')&&k.split('/').length===2).map(snap);return{docs,empty:!docs.length,size:docs.length}}})})};
const AI = (p)=>{
 window.__ai=(window.__ai||[]).concat(p.slice(0,60));
 if(p.includes('Mô tả công việc (JD)')||p.includes('Bóc tách văn bản JD')) return {title:'Chuyên viên Pháp chế',department:'Phòng Pháp chế',level:'Middle',salaryRange:'16 - 22 triệu',location:'Hà Nội',summary:'Tóm tắt JD',responsibilities:['Soạn hợp đồng'],requirements:['Cử nhân Luật'],niceToHave:[],benefits:['BHXH'],benchmarkCriteria:{technicalSkills:['Soạn thảo hợp đồng'],minExperienceYears:2,educationLevel:'Cử nhân Luật',culturalFitTraits:['Cẩn trọng']}};
 if(p.includes('bài đăng tuyển dụng')) window.__postPrompt=p;
 if(p.includes('bài đăng tuyển dụng')) return {platform:'facebook',headline:'Tuyển dụng',bodyContent:'Nội dung',callToAction:'Ứng tuyển',hashtags:['#tuyendung'],bannerCopy:{badgeText:'TUYỂN DỤNG',titleText:'X',subtitleText:'s',perksSummary:'p'}};
 if(p.includes('Đối chiếu CV với JD')) return {candidateName:'Nguyễn Văn Mới',candidateEmail:'moi@vidu.vn',candidatePhone:'0911111111',candidateExperienceYears:3,educationLevel:'Đại học',dimensionScores:[{id:'dim_1',score:4,evidence:'e'},{id:'dim_2',score:5,evidence:'e'},{id:'dim_3',score:3,evidence:'e'},{id:'dim_4',score:4,evidence:'e'},{id:'dim_5',score:4,evidence:'e'}],matchedSkills:['Excel'],missingSkills:['SAP'],strengths:['a','b'],gapsOrRisks:['c','d'],interviewQuestions:Array.from({length:10},(_, i)=>`${i+1}. [Nhóm] Câu ${i+1}`),summary:'Tóm tắt',resumeTextSnippet:'3 năm kế toán'};
 if(p.includes('email phản hồi')) return {subject:'Thư mời phỏng vấn',body:'Kính gửi anh/chị',suggestedTone:'Lịch sự',actionRecommended:'Mời phỏng vấn',replyType:'interview'};
 if(p.includes('phân tích dữ liệu tuyển dụng')) return {summaryHeadline:'Nhận định AI',executiveAnalysis:'Phân tích',funnelHealth:{status:'Tốt',bottleneck:'x',conversionRate:'40%'},channelEffectiveness:[],strategicRecommendations:['a'],forecast:'f'};
 if(p.includes('Chọn MỘT vị trí')) return {jobId:(p.includes('Đầu Bếp')&&!window.__pickAll)?'':'JD-1'};
 if(p.includes('KHÔNG đánh giá, KHÔNG cho điểm')) return {candidateName:'Nguyễn Đầu Bếp',candidateEmail:'',candidatePhone:'',summary:'6 năm đầu bếp',resumeTextSnippet:'Đầu bếp',matchedSkills:['Nấu ăn']};
 if(p.includes('tài liệu nhận diện thương hiệu')) return {companyName:'Công ty Thép Xanh',slogan:'Vững chãi từng kết cấu',colors:{primary:'#C8102E',secondary:'#1F2937',accent:'#F59E0B',background:'',text:''},fontHeading:'Montserrat',fontBody:'Roboto',tone:'Thẳng thắn, tự tin',keywords:[],avoid:['từ lóng']};
 if(p.includes('giám đốc sáng tạo')) return {ideaVi:'Ý tưởng số '+(p.match(/Phương án số (\d+)/)||[])[1],promptEn:'Wide shot of a modern accounting office at dawn, variant '+(p.match(/Phương án số (\d+)/)||[])[1]};
 return {};
};
const sample = async()=>({text:'ok'}); sample.json = async(p)=>AI(p); sample.limits=async()=>({images:true});
const drive = { async callTool(s,t,a){ window.__drive=(window.__drive||0)+1;
  if(t==='search_files'){ const id=(/parentId = '(.*)'/.exec(a.query)||[])[1];
    if(id==='ROOTFOLDER1234') return {payload:{files:[{id:'F-ketoan',title:'Kế toán tổng hợp',mimeType:'application/vnd.google-apps.folder'},{id:'f-root-1',title:'cv-goc.pdf',mimeType:'application/pdf'}]}};
    if(id==='F-ketoan') return {payload:{files:[{id:'f-kt-1',title:'cv-ketoan-1.pdf',mimeType:'application/pdf'},{id:'f-kt-2',title:'cv-ngan.pdf',mimeType:'application/pdf'}]}};
    return {payload:{files:[]}}; }
  if(t==='read_file_content'){ if(a.fileId==='f-kt-2') return {payload:{fileContent:'ngắn'}}; return {payload:{fileContent:'Họ tên: Lê Văn Drive. Kinh nghiệm 4 năm kế toán tổng hợp, quyết toán thuế, thành thạo MISA, Excel nâng cao, lập báo cáo tài chính hằng tháng.'}}; }
  throw new Error('unknown'); } };
const caps={db,sample,downloads:{save:async(o)=>{window.__saved=(window.__saved||[]).concat(o.filename);window.__savedData=(window.__savedData||{});window.__savedData[o.filename]=o.data;return {status:'saved'}}},mcp:drive,desktop:null};
window.claude={use:async(n)=>caps[n]??null};
})();
