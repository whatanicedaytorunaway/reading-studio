import {lang} from "./locale.js?v=16";

const phrase=(cn,tw,en)=>lang==="en"?en:lang==="zh-Hant"?tw:cn;
// Each quotation is transcribed from the indicated PDF page with line breaks removed.
const leaves=[
 {
  topic:phrase("自我测试","自我測試","Self-testing"),
  source:"Rodriguez et al. · 2018 · p. 14",
  quote:"For <mark>self-testing</mark>, maintaining this strategy was positively correlated with course grade in Year 2.",
  prompt:phrase("合上书，你还能想起什么？","闔上書，你還能想起什麼？","Close the book. What do you remember?"),
  student:phrase("读完一段，先不看原文，用自己的话复述。再回去找一句能印证你记忆的话。","讀完一段，先不看原文，用自己的話複述。再回去找一句能印證你記憶的話。","After a paragraph, look away and recall the point. Find a sentence that confirms or changes your memory."),
  teacher:phrase("请学生先凭记忆写下结论，再标出原文。哪些词是回看时才补上的？","請學生先憑記憶寫下結論，再標出原文。哪些詞是回看時才補上的？","Ask students to recall a finding, then mark the source. Which words did they add after reading it again?")
 },
 {
  topic:phrase("意向性","意向性","Intentionality"),
  source:"Monroe et al. · 2015 · p. 1",
  quote:"… judgments about the <mark>intentionality</mark> of high-level behaviors varied depending on social context and mental states …",
  prompt:phrase("同一个动作，换个说法，判断会变吗？","同一個動作，換個說法，判斷會變嗎？","Would different words change your judgment of the same act?"),
  student:phrase("把「他把门关上了」改成「他把别人挡在门外」。哪句话多了一层对动机的揣测？","把「他把門關上了」改成「他把別人擋在門外」。哪句話多了一層對動機的揣測？","Compare “He closed the door” with “He kept people out.” Which one suggests a motive?"),
  teacher:phrase("让两组学生分别描述同一件事的动作和目的，再比较他们对当事人意图的判断。","讓兩組學生分別描述同一件事的動作和目的，再比較他們對當事人意圖的判斷。","Ask one group to describe an action and another to describe its purpose. Compare their judgments of intent.")
 },
 {
  topic:phrase("代理指标","代理指標","Proxies"),
  source:"Zobel et al. · 2022 · p. 2",
  quote:"We argue that it is inevitable that a <mark>proxy</mark> for such applications will not be perfectly aligned with human goals.",
  prompt:phrase("翻到最后一页，就意味着读懂了吗？","翻到最後一頁，就意味著讀懂了嗎？","Does reaching the last page mean you understood it?"),
  student:phrase("找出论文里一个看得见的数字。它想衡量什么？写下一个这个数字解释不了的例子。","找出論文裡一個看得見的數字。它想衡量什麼？寫下一個這個數字解釋不了的例子。","Pick a number in the paper. What is it meant to measure? Describe one case it fails to capture."),
  teacher:phrase("请学生举出两个点击次数相同、阅读体验却不同的例子。还需要什么证据才能分辨？","請學生舉出兩個點擊次數相同、閱讀體驗卻不同的例子。還需要什麼證據才能分辨？","Ask for two reading experiences with the same click count. What other evidence would distinguish them?")
 }
];
let selected=0;
const inkBranch=`<svg class="sprig" viewBox="0 0 160 300" fill="none" aria-hidden="true">
 <defs><g id="blade"><path d="M0 0Q-23-31 0-87Q22-35 0 0Z" fill="currentColor"/><path d="M0 1Q-6-44 0-83" stroke="#55462f" stroke-width="1.1"/><path d="M0 -1Q21-35 0-86Q-5-28 0-1" fill="#fff6cf" opacity=".26"/>
 ${Array.from({length:12},(_,i)=>`<path d="M-2 ${-9-i*5}q${-7+i*.25} -5 ${-9+i*.35} -13m${9-i*.35} 13q6 -4 ${11-i*.35} -17" stroke="#55452d" stroke-width=".6" opacity=".48"/>`).join("")}</g></defs>
 <g transform="rotate(9 80 155)">
 <path d="M49 290Q96 201 79 136Q72 101 93 43M76 219Q90 188 114 175M79 204Q67 154 45 141M81 153Q88 115 110 91M78 125Q71 100 52 85" stroke="#765937" stroke-width="2" stroke-linecap="round"/>
 <use href="#blade" transform="translate(80 86) rotate(14) scale(.94)" color="#a47837"/>
 <use href="#blade" transform="translate(69 105) rotate(-36) scale(.97)" color="#997438"/>
 <use href="#blade" transform="translate(91 123) rotate(40) scale(1.1)" color="#a68b50"/>
 <use href="#blade" transform="translate(68 169) rotate(-45) scale(1.05)" color="#826539"/>
 <use href="#blade" transform="translate(83 205) rotate(48) scale(.98)" color="#a78645"/>
 <use href="#blade" transform="translate(72 239) rotate(-30) scale(.91)" color="#bc8844"/>
 </g></svg>`;
function paper(view,row,i) {
 const label=view==="teacher"?phrase("课堂提问","課堂提問","Class prompt"):view==="student"?phrase("阅读练习","閱讀練習","Reading exercise"):phrase("页边札记","頁邊札記","In the margins");
 return `<div class="leafText" aria-hidden="${i!==selected}"><div class="leafTop"><span>${label}</span><span>0${i+1}　/　03</span></div>
 <div class="leafQuestion">${row.prompt}<svg aria-hidden="true" viewBox="0 0 180 10" fill="none"><path d="M2 8Q90 -1 178 5M38 8Q90 4 147 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></div>
 ${view==="home"?`<q lang="en">${row.quote}</q><cite>${row.source}</cite>`:`<div class="leafIdea">${row[view]}</div>`}
 </div>`;
}
export function notebookArt(view){
 const label=phrase("切换论文关键词","切換論文關鍵詞","Choose a paper keyword");
 return `<div class="notebookArt" data-view="${view}">
 <div class="leafStack">
 <div class="leafTabs" role="radiogroup" aria-label="${label}">${leaves.map((l,i)=>`<label><input type="radio" name="keyword" value="${i}" ${selected===i?"checked":""}><span>${l.topic}</span></label>`).join("")}</div>
 <div class="leafSheet"><div class="leafContent" aria-live="polite" aria-atomic="true">${leaves.map((row,i)=>paper(view,row,i)).join("")}</div></div>
 ${inkBranch}<span class="tape" aria-hidden="true"></span>
 </div></div>`;
}
export function bindPages(){
 const book=document.querySelector(".notebookArt");
 if(!book)return;
 const tabs=[...book.querySelectorAll("input")];
 function show(i){
  if(selected===i)return;
  selected=i;
  tabs[i].checked=true;
  book.querySelectorAll(".leafText").forEach((el,j)=>el.setAttribute("aria-hidden",j!==i));
 }
 book.onchange=e=>{if(tabs.includes(e.target))show(+e.target.value)};
 let start;
 book.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
 book.ontouchend=e=>{
   if(!start)return;
   const delta=e.changedTouches[0].clientX-start.clientX;
   if(Math.abs(delta)>48&&Math.abs(delta)>1.4*Math.abs(e.changedTouches[0].clientY-start.clientY))
    show((selected+(delta<0?1:2))%3);
   start=null;
 };
}
