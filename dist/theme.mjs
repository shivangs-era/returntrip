export const themes=Object.freeze(['castle','blue','contrast']);
export const chooseTheme=value=>themes.includes(value)?value:'castle';
const key='returntrip-theme', picker=document.getElementById('theme');
function apply(value){
 const theme=chooseTheme(value);
 document.documentElement.setAttribute('data-theme',theme);
 picker.value=theme;
 return theme;
}
if(picker){
 let saved;
 try{saved=localStorage.getItem(key);}catch{}
 apply(saved);
 picker.addEventListener('change',()=>{
   const theme=apply(picker.value);
   try{localStorage.setItem(key,theme);}catch{}
 });
}
