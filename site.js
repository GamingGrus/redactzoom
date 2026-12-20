import {applyLocale,applyTranslations,languagePicker,mountLanguagePicker} from './i18n.js';
function render(){
 applyLocale();applyTranslations();
 const host=document.getElementById('siteLanguage');
 if(host){host.innerHTML=languagePicker();mountLanguagePicker(render)}
}
render();
