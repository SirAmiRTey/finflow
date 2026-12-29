try {
  var saved = localStorage.getItem('finflow_lang');
  var lang = saved === 'fa' || saved === 'en' ? saved : 'en';
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
} catch (_e) {
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
}
