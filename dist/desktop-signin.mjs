// The browser half of signing in the desktop app: confirm who you are, then hand the app a one-time code.
const query=new URLSearchParams(location.search);
const port=Number(query.get('port')),challenge=query.get('challenge')??'',state=query.get('state')??'';
const message=document.querySelector('#message'),action=document.querySelector('#action');
const say=text=>{message.textContent=text;};

async function call(path,body){
  const response=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.message??'Wayfarer accounts could not be reached.');
  return data;
}

function confirm(user){
  say('Sign in the Wayfarer app on this computer as '+user.email+'?');
  const button=document.createElement('button');
  button.textContent='Sign in the app';
  button.onclick=async()=>{
    button.disabled=true;
    try{
      const {code}=await call('/api/account/desktop-code',{challenge});
      // Only ever this computer: the code never leaves it.
      location.href='http://127.0.0.1:'+port+'/desktop-auth?'+new URLSearchParams({code,state});
    }catch(error){say(error.message);button.disabled=false;}
  };
  action.replaceChildren(button);
}

async function google(clientId){
  say('Sign in with Google to continue. New to the beta? Open your invite link first, then come back.');
  await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.onload=resolve;script.onerror=()=>reject(Error('Google sign-in could not load.'));
    document.head.append(script);
  });
  const {nonce}=await call('/api/auth/nonce',{});
  window.google.accounts.id.initialize({client_id:clientId,nonce,callback:async({credential})=>{
    try{confirm((await call('/api/auth/google',{credential})).user);}catch(error){say(error.message);}
  }});
  window.google.accounts.id.renderButton(action,{theme:'outline',size:'large',text:'signin_with'});
}

try{
  if(!(port>1023&&port<65536)||!/^[a-f0-9]{64}$/.test(challenge)||!state)throw Error('Start sign-in from the Wayfarer app.');
  const session=await call('/api/auth/session');
  if(session.user)confirm(session.user);
  else await google(session.googleClientId);
}catch(error){say(error.message);}
