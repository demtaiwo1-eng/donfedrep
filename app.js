const menu=document.getElementById("menuToggle");const nav=document.getElementById("mainNav");menu?.addEventListener("click",()=>{const open=nav.classList.toggle("open");menu.setAttribute("aria-expanded",String(open));});nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("open");menu?.setAttribute("aria-expanded","false");}));const theme=document.getElementById("themeToggle");theme?.addEventListener("click",()=>{document.body.classList.toggle("dark");theme.setAttribute("aria-label",document.body.classList.contains("dark")?"Switch to light theme":"Switch to dark theme");});document.getElementById("year").textContent=new Date().getFullYear();


async function loadPublicProjects(){
  const config=window.DONFEDREP_CONFIG||{};
  if(!config.supabaseUrl||!config.supabaseAnonKey||config.supabaseUrl.includes('YOUR_PROJECT')||config.supabaseAnonKey.includes('YOUR_'))return;
  const host=document.getElementById('publicProjectRegister');if(!host)return;
  try{
    const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.120.0');
    const client=createClient(config.supabaseUrl,config.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await client.from('projects').select('id,title,description,location,budget,stage,published_at').eq('status','published').order('published_at',{ascending:false}).limit(8);
    if(error)throw error;
    if(!data?.length)return;
    const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    host.classList.add('register-populated');
    host.innerHTML=data.map(p=>`<article class="public-project-card"><span class="status-pill">VERIFIED PUBLIC RECORD</span><h3>${escapeHtml(p.title)}</h3><p>${escapeHtml(p.description)}</p><div class="project-meta"><span>⌖ ${escapeHtml(p.location)}</span><span>₦ ${p.budget==null?'Not stated':new Intl.NumberFormat('en-NG').format(p.budget)}</span><span>${escapeHtml(p.stage.replaceAll('_',' ').toUpperCase())}</span></div></article>`).join('');
  }catch(error){console.error('Could not load public project register',error);}
}
loadPublicProjects();


async function loadPublicUpdates(){
  const config=window.DONFEDREP_CONFIG||{};
  if(!config.supabaseUrl||!config.supabaseAnonKey||config.supabaseUrl.includes('YOUR_PROJECT')||config.supabaseAnonKey.includes('YOUR_'))return;
  const host=document.getElementById('publicUpdates');if(!host)return;
  try{
    const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.120.0');
    const client=createClient(config.supabaseUrl,config.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await client.from('legislative_activities').select('id,title,description,activity_type,activity_date,source_url,published_at').eq('status','published').order('published_at',{ascending:false}).limit(5);
    if(error)throw error;if(!data?.length)return;
    host.innerHTML='<div class="update-label">VERIFIED PUBLIC RECORDS</div>';
    data.forEach(r=>{
      const article=document.createElement('article');article.className='public-update-item';
      const badge=document.createElement('span');badge.className='status-pill';badge.textContent='PUBLISHED · '+r.activity_type.replaceAll('_',' ').toUpperCase();article.append(badge);
      const title=document.createElement('h3');title.textContent=r.title;article.append(title);
      const desc=document.createElement('p');desc.textContent=r.description;article.append(desc);
      const meta=document.createElement('small');meta.textContent=r.activity_date||'Date not supplied';
      if(r.source_url){const link=document.createElement('a');link.href=r.source_url;link.target='_blank';link.rel='noopener';link.textContent=' · View source ↗';meta.append(link);}
      article.append(meta);host.append(article);
    });
  }catch(error){console.error('Could not load public activity feed',error);}
}
loadPublicUpdates();

const requestForm=document.getElementById('publicRequestForm');
requestForm?.addEventListener('submit',async event=>{
  event.preventDefault();
  const feedback=document.getElementById('publicRequestFeedback');
  const button=requestForm.querySelector('button[type="submit"]');
  const config=window.DONFEDREP_CONFIG||{};
  if(!config.supabaseUrl||!config.supabaseAnonKey||config.supabaseUrl.includes('YOUR_PROJECT')||config.supabaseAnonKey.includes('YOUR_')){
    feedback.textContent='The request portal is not connected yet. Please try again after the service is activated.';
    feedback.className='form-feedback error';return;
  }
  button.disabled=true;button.textContent='Submitting…';feedback.textContent='Sending your request securely…';feedback.className='form-feedback';
  try{
    const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.120.0');
    const client=createClient(config.supabaseUrl,config.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const values=new FormData(requestForm);
    const {error}=await client.from('citizen_requests').insert({
      full_name:String(values.get('full_name')).trim(),
      contact:String(values.get('contact')).trim(),
      category:String(values.get('category')),
      title:String(values.get('title')).trim(),
      message:String(values.get('message')).trim()
    });
    if(error)throw error;
    requestForm.reset();feedback.textContent='Your request has been received. Please keep your contact channel available for a response.';feedback.className='form-feedback success';
  }catch(error){console.error(error);feedback.textContent='We could not submit your request. Please try again later.';feedback.className='form-feedback error';}
  finally{button.disabled=false;button.innerHTML='Submit request <span>↗</span>';}
});
