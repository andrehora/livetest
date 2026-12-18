import { $id } from './dom.js';

/* ---------- What a grader looks for ----------
   The ? buttons in the Coverage, Mutation and Smells tabs open this dialog, as
   the app bar's ? opens the basics (guide.js): what line and branch coverage
   mean, Mutation's operators, or the smells looked for. Nothing in it is stored. */
const dlg = $id('info'), body = $id('infoBody');

// Show `content`, a node, under `title`
export function openInfo(title, content){
  $id('infoTitle').textContent = title;
  body.setAttribute('aria-label', title);
  body.replaceChildren(content);
  dlg.showModal();
  body.scrollTop = 0;
  body.focus();
}
$id('infoClose').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
