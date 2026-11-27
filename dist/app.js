const sessions={
  all:[
    {day:'월',date:'23',items:[['swim','기술 수영','45분 · 1.8km','done'],['run','회복 러닝','30분 · 5km','done']]},
    {day:'화',date:'24',items:[['bike','스위트스팟','60분 · 실내','done']]},
    {day:'수',date:'25',items:[['swim','지구력 수영','50분 · 2.1km','done']]},
    {day:'목',date:'26',items:[['run','템포 러닝','60분 · 10.2km','done']]},
    {day:'금',date:'27',items:[['swim','연속 수영','30분 · 1.4km','done']]},
    {day:'토',date:'28',today:true,items:[['bike','지구력 라이딩','2시간 30분 · Z2','planned']]},
    {day:'일',date:'29',items:[['rest','회복 / 휴식','가벼운 스트레칭','planned']]}
  ]
};
const grid=document.querySelector('#weekGrid');
function render(filter='all'){
  grid.innerHTML=sessions.all.map(d=>`<article class="day-card ${d.today?'today':''}"><div class="day-head"><span>${d.day}요일</span><strong>${d.date}</strong></div>${d.items.filter(i=>filter==='all'||i[0]===filter||(filter==='run'&&i[0]==='rest')).map(i=>`<div class="session ${i[0]} ${i[3]}"><strong>${i[1]}</strong><span>${i[2]}</span></div>`).join('')||'<div class="session rest"><strong>해당 세션 없음</strong><span>회복에 집중</span></div>'}</article>`).join('');
}
render();
document.querySelectorAll('.filter').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.filter').forEach(b=>b.classList.remove('active'));btn.classList.add('active');render(btn.dataset.filter)}));
let offset=0;const labels=['11월 16일 – 22일','11월 23일 – 29일','11월 30일 – 12월 6일'];
function week(delta){offset=Math.max(-1,Math.min(1,offset+delta));document.querySelector('#weekLabel').textContent=labels[offset+1];showToast(offset===0?'이번 주 기록을 불러왔습니다':offset<0?'지난주 기록을 불러왔습니다':'다음 주 계획을 불러왔습니다')}
document.querySelector('#prevWeek').addEventListener('click',()=>week(-1));document.querySelector('#nextWeek').addEventListener('click',()=>week(1));
const toast=document.querySelector('#toast');let toastTimer;function showToast(text){toast.textContent=text;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),2200)}
document.querySelector('#saveReview').addEventListener('click',e=>{e.currentTarget.textContent='저장됨';showToast('주말 리뷰를 임시 저장했습니다')});
document.querySelector('#addLog').addEventListener('click',()=>showToast('실제 기록 연결은 다음 단계에서 지원합니다'));
document.querySelector('.menu-button').addEventListener('click',()=>document.querySelector('.sidebar').classList.toggle('open'));
document.querySelectorAll('.nav-link').forEach(link=>link.addEventListener('click',()=>{document.querySelectorAll('.nav-link').forEach(l=>l.classList.remove('active'));link.classList.add('active');document.querySelector('.sidebar').classList.remove('open')}));
