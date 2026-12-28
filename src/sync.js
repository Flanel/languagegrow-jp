import {createClient} from '@supabase/supabase-js'
import {deployment} from './deployment.js'
const key='linguagrow.supabase.config.v1'
let client=null
let currentConfig=null
export const defaultConfig = {url:import.meta.env.VITE_SUPABASE_URL||deployment.url,key:import.meta.env.VITE_SUPABASE_ANON_KEY||deployment.key}
export function getConfig(){try {return JSON.parse(localStorage.getItem(key)||'null') || defaultConfig}catch{return defaultConfig}}
export function configure(url,publicKey){
  const u=new URL(url)
  if(u.protocol!=='https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(u.hostname) || u.pathname!=='/' || u.username || u.password || u.search || u.hash) throw Error('Masukkan URL HTTPS proyek Supabase (.supabase.co).')
  if(!publicKey || publicKey.startsWith('sb_secret_')) throw Error('Gunakan publishable atau anon key, bukan service-role/secret key.')
  if(publicKey.startsWith('eyJ')){try{const body=JSON.parse(atob(publicKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))); if(body.role==='service_role') throw Error('service_role')}catch(e){if(e.message==='service_role')throw Error('Jangan gunakan service-role key.')}}
  localStorage.setItem(key,JSON.stringify({url:u.origin,key:publicKey.trim()}))
  client=null;return getClient()
}
export function getClient(){
  const cfg=getConfig()
  if(!cfg.url || !cfg.key)return null
  if(!client|| currentConfig?.url!==cfg.url||currentConfig?.key!==cfg.key){
    currentConfig=cfg
    client=createClient(cfg.url,cfg.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})
  }
  return client
}
export async function getSession(){const c=getClient();if(!c)return null;const {data,error}=await c.auth.getSession();if(error)throw error;return data.session}
export async function signIn(email,password){const c=getClient();if(!c)throw Error('Konfigurasi Supabase dahulu.');const {data,error}=await c.auth.signInWithPassword({email,password});if(error)throw error;return data.session}
export async function signOut(){const c=getClient();if(c)await c.auth.signOut({scope:'local'})}
export async function fetchState(){const c=getClient();if(!c)throw Error('Supabase belum dikonfigurasi.');const {data,error}=await c.rpc('get_learning_state');if(error)throw error;return data}
export async function commitState(pending){const c=getClient();if(!c)throw Error('Supabase belum dikonfigurasi.');const {data,error}=await c.rpc('commit_learning_state',{p_state:pending.state,p_expected_revision:pending.expectedRevision,p_request_id:pending.requestId});if(error)throw error;return data}
