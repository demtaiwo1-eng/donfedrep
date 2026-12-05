const menu=document.getElementById("menuToggle");const nav=document.getElementById("mainNav");menu?.addEventListener("click",()=>{const open=nav.classList.toggle("open");menu.setAttribute("aria-expanded",String(open));});nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("open");menu?.setAttribute("aria-expanded","false");}));const theme=document.getElementById("themeToggle");theme?.addEventListener("click",()=>{document.body.classList.toggle("dark");theme.setAttribute("aria-label",document.body.classList.contains("dark")?"Switch to light theme":"Switch to dark theme");});document.getElementById("year").textContent=new Date().getFullYear();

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
    const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2');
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
