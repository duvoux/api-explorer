(function() {
  var d = document.documentElement;
  function paint() {
    var t = chosen ? theme : d.getAttribute('data-theme-default') || 'dark';
    if (t !== 'auto') d.setAttribute('data-theme', t);
  }
  // Dark unless the visitor chose otherwise: 'light', 'dark', or 'auto' (follow the system)
  var theme = localStorage.getItem('theme');
  var chosen = theme === 'light' || theme === 'dark' || theme === 'auto';

  // Topic look (open-data tools): decided once per tab, from the first page seen.
  // Landing on a topic page from outside -> "topic" (its own palette on every topic page);
  // anything else (home page first, or a link from another duvoux.net page) -> "site" (terminal theme).
  // ?theme=topic or ?theme=site forces it; the toggle on topic pages flips it.
  var topic = d.getAttribute('data-topic');
  var KEY = 'duvoux-look';
  var look = null;
  try { look = sessionStorage.getItem(KEY); } catch (e) {}
  var fromSite = false;
  try { fromSite = !!document.referrer && new URL(document.referrer).host === location.host; } catch (e) {}
  var forced = new URLSearchParams(location.search).get('theme');
  // Redesigned topics (data-redone): their own look for everyone, wherever they come from, in light (the tools: in dark) unless a
  // theme was chosen; the terminal look only for those who asked for it (remembered in this browser)
  if (d.hasAttribute('data-redone')) {
    var terminal = false;
    try { terminal = localStorage.getItem('duvoux-terminal') === '1'; } catch (e) {}
    if (forced === 'topic') terminal = false;
    if (forced === 'site') terminal = true;
    if (!terminal) {
      d.classList.add('topic-theme');
      d.setAttribute('data-theme-default', topic === 'tools' ? 'dark' : 'light');
    }
    paint();
    return;
  }
  paint();
  if (forced === 'topic' || forced === 'site') look = forced;
  else if (!look) look = topic && !fromSite ? 'topic' : 'site';
  try { sessionStorage.setItem(KEY, look); } catch (e) {}
  if (topic && look === 'topic') d.classList.add('topic-theme');
})();
