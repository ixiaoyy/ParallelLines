"""固定 Matrix 娱乐模块运维；无任意命令、域名、路径或版本输入。"""
import contextlib
import hashlib
import http.client
import json
import os
from pathlib import Path
import platform
import re
import secrets
import shutil
import signal
import socket
import ssl
import subprocess
import sys
import time
import types
import urllib.error
import urllib.parse
import urllib.request


PROJECT = 'parallellines-entertainment'
ROOT = Path('/data/services/parallellines-entertainment')
STATE = ROOT / 'deployment.json'
MAIN_CONFIG = Path('/opt/parallellines/deploy/nginx/default.conf')
DOMAINS = ('tavern.pingxingxian.space', 'matrix.pingxingxian.space')
SERVICES = ('element', 'synapse', 'postgres')
PORTS = (13101, 13102)
MAX_OUTPUT = 4 * 1024 * 1024
OPERATIONS = ('inventory', 'prepare', 'deploy', 'bootstrap', 'prepare-tls', 'publish', 'retract',
              'install-renewal', 'renew', 'renewal-status', 'scheduled-renew', 'health', 'stop')
SOURCE_REVISION = '5b96163a00f7c4877150cd5185fc510436ed6697'
SOURCE_BASE = 'https://raw.githubusercontent.com/ixiaoyy/parallellines-entertainment/' + SOURCE_REVISION + '/'
PREPARED = ROOT / 'prepared.json'
SOURCE_FILES = ('compose.yaml', 'upstream.lock.json', 'config/element.json', 'config/synapse-public.yaml')
CERTIFICATE_ROOT = Path('/opt/parallellines/var/letsencrypt')
HTTP01_ROOT = Path('/opt/parallellines/var/certbot')
CERTIFICATE_NAME = 'parallellines-entertainment'
TLS_PREPARED = ROOT / 'tls-prepared.json'
PUBLIC_STATE = ROOT / 'public-entry.json'
RENEWAL_STATE = ROOT / 'renewal.json'
RENEWAL_LAST = ROOT / 'renewal-last.json'
RUNTIME_PROGRAM = ROOT / 'operations.py'
RENEWAL_CRON = Path('/etc/cron.d/parallellines-entertainment-renew')
EDGE_NETWORK = 'pl-official-candidate-20261030_default'
GATEWAY_CONF_NAME = 'parallellines-entertainment.conf'
GATEWAY_LAYER = '/etc/nginx/conf.d/' + GATEWAY_CONF_NAME
GATEWAY_SITES_DIR = Path('/opt/parallellines/nginx/sites.d')
GATEWAY_PERSISTENT_CONF = GATEWAY_SITES_DIR / GATEWAY_CONF_NAME
GATEWAY_CONTAINER_CONF = '/etc/nginx/sites.d/' + GATEWAY_CONF_NAME
GATEWAY_INCLUDE_SOURCE = Path('/opt/parallellines/deploy/nginx/sites.d/00-include-sites.conf')
GATEWAY_INCLUDE_CONTAINER = '/etc/nginx/conf.d/zz-gateway-sites.conf'
GATEWAY_SITES_VERIFY = Path('/opt/parallellines/deploy/nginx/sites.d/verify-gateway-sites.mjs')
GATEWAY_SITES_MARKER = Path('/opt/parallellines/.deployment/gateway-sites-enabled')
GATEWAY_REQUIRED_ROUTE = GATEWAY_CONF_NAME + '=' + ','.join(DOMAINS)
WECHAT_GATEWAY_BEFORE = Path('/data/services/pingx-wechat-production/gateway-before.conf')
MATRIX_ADMIN_LOCATION = b'    location ~ ^/_synapse/admin(?:/|$) { return 404; }\n'
# WeChat 已在持久网关中新增独立入口；Tavern 发布不得重写或删除这段路由。
WECHAT_GATEWAY_LOCATION = b'''    # pingx-wechat-binding-live
    location ~ ^/_pingx/wechat/v1(?:/|$) {
        set $pl_wechat_binding pingx-wechat-binding-live:3086;
        access_log off;
        client_max_body_size 8k;
        proxy_pass http://$pl_wechat_binding$request_uri;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Authorization $http_authorization;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 45s;
    }
'''
LEGACY_NATIVE_SOURCE_SHA = '005694547821f42e5778ab7819970e3f113599d3c57cd47e6bcb4732f8184335'
LEGACY_RUNTIME_BACKUP = ROOT / 'runtime/operations.before-persistent-sites-1abefac5.py'
TOOLS_DIRECTORY = Path('/opt/parallellines-tools/ops')
TOOLS_SOURCE_DIGESTS = {
    'tls.py': '844134baef2d45170db29dd1d9504b1e3e51c2a2545129d0ac3b13d58c019142',
    'managed_config.py': '7a4ed86ebb241261029c11becbd40cfad37ca0cdc9e3226fb352b80ebd4d1807',
}
_TOOLS_MODULE = None
CERTBOT_PROCESS_GUARD = ("import subprocess,sys;p=subprocess.Popen(sys.argv[1:]);\n"
                        "try: code=p.wait(timeout=240)\n"
                        "except subprocess.TimeoutExpired:\n"
                        " p.terminate()\n"
                        " try: p.wait(timeout=10)\n"
                        " except subprocess.TimeoutExpired: p.kill();p.wait(timeout=5)\n"
                        " code=124\n"
                        "sys.exit(code)")
IMAGES = {
    'element': 'ghcr.io/element-hq/element-web:v1.12.35@sha256:406b48b80153818284a235fa3600b2a5b5b6b0aa0e4ef4896b36d8d3461352f3',
    'synapse': 'ghcr.io/element-hq/synapse:v1.165.0@sha256:673b4223c81a7634fd07d832b939a58f97081cfdaae7cdd2d1664cdcf7611b62',
    'postgres': 'postgres:17@sha256:0d938e975177bef9f1f61f3f9dbcf2e0aa0a139568f66d3415ed8892eb97f6ac',
}

# 只在锁定的官方 Synapse 镜像内使用其 PyYAML，避免给共享宿主安装依赖。
MERGE_CONFIG_PROGRAM = r'''
import json,os
from pathlib import Path
import yaml
data=Path('/data')
target=data/'homeserver.yaml'
public=yaml.safe_load(Path('/release-config/synapse-public.yaml').read_text())
actual=yaml.safe_load(target.read_text())
assert actual['server_name']=='matrix.pingxingxian.space'
assert public['server_name']==actual['server_name']
assert public['enable_registration'] is True and public['registration_requires_token'] is True
assert 'password' not in public['database']['args']
assert public['database']['name']=='psycopg2'
secret=Path('/release-private/postgres-password').read_text().strip()
assert len(secret)>=32
for name,value in public.items(): actual[name]=value
actual['database']['args']['password']=secret
assert actual.get('registration_shared_secret') and actual.get('signing_key_path')
assert Path(actual['signing_key_path']).is_file()
target.write_text(yaml.safe_dump(actual,sort_keys=False))
os.chown(target,991,991)
os.chmod(target,0o600)
print(json.dumps({'complete':True,'native_configuration_merged':True}))
'''

# 凭据仅在本模块容器内生成并落私有文件；命令参数和共享报告不携带真实值。
BOOTSTRAP_PROGRAM = r'''
import hashlib,hmac,json,os,re,secrets,signal,time,urllib.error,urllib.request
from pathlib import Path
import yaml
ROOT=Path('/data')
RECORD=ROOT/'bootstrap-private.json'
SOURCE='5b96163a00f7c4877150cd5185fc510436ed6697'
SERVER='matrix.pingxingxian.space'
USER='pl_admin'
BASE='http://127.0.0.1:8008'
class BootstrapError(Exception): pass
def need(value,code):
 if not value: raise BootstrapError(code)
def save(value):
 need(not RECORD.is_symlink(),'bootstrap_record_symlink')
 temp=ROOT/('bootstrap-private.new-'+secrets.token_hex(8))
 fd=os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as stream:
  json.dump(value,stream,sort_keys=True,indent=2);stream.write('\n');stream.flush();os.fsync(stream.fileno())
 os.replace(temp,RECORD)
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args): return None
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
def request(method,path,body=None,token=None):
 headers={'Content-Type':'application/json'}
 if token: headers['Authorization']='Bearer '+token
 value=json.dumps(body).encode() if body is not None else None
 req=urllib.request.Request(BASE+path,data=value,headers=headers,method=method)
 try:
  response=opener.open(req,timeout=6)
 except urllib.error.HTTPError as error:
  response=error
 except (OSError,urllib.error.URLError):
  return 0,{'errcode':'BOOTSTRAP_TRANSPORT'}
 with response:
  raw=response.read(65537)
  if len(raw)>65536: return 0,{'errcode':'BOOTSTRAP_RESPONSE_BOUND'}
  try: parsed=json.loads(raw)
  except (ValueError,UnicodeError): return 0,{'errcode':'BOOTSTRAP_RESPONSE_JSON'}
  if not isinstance(parsed,dict): return 0,{'errcode':'BOOTSTRAP_RESPONSE_TYPE'}
  return response.code,parsed
def available():
 status,value=request('GET','/_matrix/client/v3/register/available?username='+USER)
 if status==200 and value.get('available') is True: return True
 if value.get('errcode')=='M_USER_IN_USE': return False
 raise BootstrapError('native_username_availability_unconfirmed')
def login(password):
 return request('POST','/_matrix/client/v3/login',{
  'type':'m.login.password','identifier':{'type':'m.id.user','user':USER},
  'password':password,'device_id':'PL_BOOTSTRAP','initial_device_display_name':'Initial server bootstrap'})
def register(password,shared):
 status,nonce=request('GET','/_synapse/admin/v1/register')
 need(status==200 and isinstance(nonce.get('nonce'),str),'native_registration_nonce_failed')
 mac=hmac.new(shared.encode(),digestmod=hashlib.sha1)
 mac.update(('\0'.join((nonce['nonce'],USER,password,'admin'))).encode())
 status,value=request('POST','/_synapse/admin/v1/register',{
  'nonce':nonce['nonce'],'username':USER,'password':password,'admin':True,
  'mac':mac.hexdigest(),'inhibit_login':True})
 need(status==200 and value.get('user_id')=='@'+USER+':'+SERVER,
      'native_admin_registration_failed_or_existing_user')
def matching_invite(token,access):
 status,value=request('GET','/_synapse/admin/v1/registration_tokens',token=access)
 need(status==200 and isinstance(value.get('registration_tokens'),list),'native_invite_listing_failed')
 need(len(value['registration_tokens'])<=256,'native_invite_listing_bound')
 matches=[item for item in value['registration_tokens'] if item.get('token')==token]
 need(len(matches)<=1,'duplicate_native_invite')
 return matches[0] if matches else None
def deadline(*args): raise BootstrapError('bootstrap_deadline')
report={'complete':False,'errors':[]}
access=None
record=None
owned_record=False
signal.signal(signal.SIGALRM,deadline);signal.alarm(70)
try:
 cfg=yaml.safe_load((ROOT/'homeserver.yaml').read_text())
 need(cfg.get('server_name')==SERVER,'bootstrap_server_name_changed')
 need(cfg.get('enable_registration') is True and cfg.get('registration_requires_token') is True,
      'native_invitation_mode_required')
 shared=cfg.get('registration_shared_secret')
 need(isinstance(shared,str) and len(shared)>=16,'native_registration_secret_missing')
 if RECORD.exists():
  need(not RECORD.is_symlink() and RECORD.is_file() and RECORD.stat().st_size<=16384,
       'bootstrap_record_not_regular')
  need(RECORD.stat().st_uid==0 and RECORD.stat().st_mode&0o077==0,'bootstrap_record_not_private')
  record=json.loads(RECORD.read_text())
  need(record.get('schema')==1 and record.get('source_revision')==SOURCE and
       record.get('server_name')==SERVER and record.get('username')==USER,'bootstrap_record_identity_changed')
  need(isinstance(record.get('password'),str) and len(record['password'])>=48,'bootstrap_password_record_invalid')
  need(isinstance(record.get('invite_token'),str) and
       re.fullmatch('[A-Za-z0-9._~-]{32,64}',record['invite_token']),'bootstrap_invite_record_invalid')
  owned_record=True
 else:
  need(not RECORD.is_symlink(),'bootstrap_record_symlink')
  need(available(),'bootstrap_admin_already_exists_not_owned')
  record={'schema':1,'source_revision':SOURCE,'server_name':SERVER,'username':USER,
          'password':secrets.token_urlsafe(48),'invite_token':secrets.token_urlsafe(32),
          'uses_allowed':10,'expiry_time':int((time.time()+7*86400)*1000),
          'registration_attempted':False,'admin_created':False,'invite_attempted':False,
          'invite_created':False,'status':'pending'}
  owned_record=True
  save(record)
 if not record.get('admin_created'):
  if record.get('registration_attempted'):
   # 上次注册可能已提交而响应丢失；只用本次私有口令复核，不接管或重置未知用户。
   status,value=login(record['password'])
   if status==200:
    need(value.get('user_id')=='@'+USER+':'+SERVER,'bootstrap_login_identity_changed')
    access=value.get('access_token');record['admin_created']=True;save(record)
   else:
    need(available(),'pending_admin_registration_unresolved_no_reset')
  else:
   need(available(),'bootstrap_admin_became_existing_not_owned')
  if not record.get('admin_created'):
   record['registration_attempted']=True;save(record)
   register(record['password'],shared)
   record['admin_created']=True;save(record)
 if access is None:
  status,value=login(record['password'])
  need(status==200 and value.get('user_id')=='@'+USER+':'+SERVER,'native_admin_login_failed_no_reset')
  access=value.get('access_token')
 need(isinstance(access,str) and access,'native_admin_access_missing')
 record['admin_login_verified']=True;save(record)
 need(record.get('uses_allowed')==10 and isinstance(record.get('expiry_time'),int),
      'bootstrap_invite_policy_changed')
 need(record['expiry_time']>int(time.time()*1000),'bootstrap_invite_expired_no_automatic_replacement')
 invite=matching_invite(record['invite_token'],access)
 if invite is None:
  need(not record.get('invite_created'),'bootstrap_invite_missing_no_recreation')
  record['invite_attempted']=True;save(record)
  status,created=request('POST','/_synapse/admin/v1/registration_tokens/new',{
   'token':record['invite_token'],'uses_allowed':10,'expiry_time':record['expiry_time']},token=access)
  if status==200:
   invite=created
  else:
   # 原生 token 唯一约束处理响应丢失后的同码重试，不另发第二个邀请码。
   invite=matching_invite(record['invite_token'],access)
   need(invite is not None,'native_invite_creation_failed')
 else:
  need(record.get('invite_attempted') or record.get('invite_created'),'unexpected_existing_native_invite')
 need(invite.get('token')==record['invite_token'] and invite.get('uses_allowed')==10 and
      invite.get('expiry_time')==record['expiry_time'],'native_invite_policy_mismatch')
 record['invite_created']=True;record['status']='complete';record.pop('last_error_codes',None);save(record)
 report.update(complete=True,native_admin_login_verified=True,native_invite_created=True,
               invite_uses_allowed=10,invite_expiry_time_ms=record['expiry_time'],
               private_handoff_path='/data/services/parallellines-entertainment/data/synapse/bootstrap-private.json')
except BootstrapError as error:
 report['errors'].append(str(error));report['pending']=True
except Exception as error:
 report['errors'].append('native_bootstrap:'+type(error).__name__);report['pending']=True
finally:
 signal.alarm(0)
 if isinstance(access,str) and access:
  status,_=request('POST','/_matrix/client/v3/logout',{},token=access)
  report['bootstrap_session_logged_out']=status==200
  if status!=200:
   report['complete']=False;report['pending']=True;report['errors'].append('bootstrap_session_logout_unconfirmed')
if not report['complete'] and owned_record:
 record['status']='pending';record['last_error_codes']=report['errors']
 try: save(record)
 except Exception as error: report['errors'].append('private_pending_record:'+type(error).__name__)
print(json.dumps(report,sort_keys=True))
raise SystemExit(0 if report['complete'] else 2)
'''


class OperationError(RuntimeError):
    """只输出稳定错误码，不展开命令输出、运行环境或用户数据。"""


class TLSPreparationError(OperationError):
    """携带非秘密 HTTP01 结果和是否已调用 Certbot，不包含验证值或原始日志。"""

    def __init__(self, code, checks, command_invoked=False):
        super().__init__(code)
        self.checks = checks
        self.command_invoked = command_invoked


def check(value, code):
    if not value:
        raise OperationError(code)


class Runner:
    """固定 argv、单项超时和总时限；不调用 shell 或透传未知参数。"""

    def __init__(self, seconds=180):
        self.end = time.monotonic() + seconds

    def run(self, label, args, timeout=15, accepted=(0,)):
        remaining = self.end - time.monotonic()
        check(remaining > 0, 'operation_deadline_reached')
        try:
            result = subprocess.run(args, capture_output=True, text=True,
                                    timeout=min(timeout, remaining), check=False)
        except (OSError, subprocess.TimeoutExpired) as error:
            raise OperationError(label + ':' + type(error).__name__) from None
        check(len(result.stdout) + len(result.stderr) <= MAX_OUTPUT, label + ':output_limit')
        check(result.returncode in accepted, label + ':exit_' + str(result.returncode))
        return result


def owned(path):
    """仅允许固定新模块目录，拒绝任一级软链；不会创建目录。"""
    path = Path(path)
    check(path == ROOT or ROOT in path.parents, 'path_outside_module')
    for item in (path, *path.parents):
        check(not item.is_symlink(), 'module_path_symlink')
    return path


def digest(value):
    """返回文件/元数据摘要，只用于本任务完整性和并发前像，不输出秘密值。"""
    if not isinstance(value, bytes):
        value = json.dumps(value, sort_keys=True, separators=(',', ':')).encode()
    return hashlib.sha256(value).hexdigest()


def private_record(path, value):
    """原子保存固定新目录内的私有状态；不覆盖软链，不向日志展开记录。"""
    path = owned(path)
    check(path.parent.is_dir(), 'record_parent_missing')
    temporary = owned(path.with_name(path.name + '.new-' + secrets.token_hex(8)))
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'wb') as stream:
        stream.write((json.dumps(value, sort_keys=True, indent=2) + '\n').encode())
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)


def read_record(path):
    """只读取本项目有限私有状态；不会读取其他系统密钥或数据库。"""
    path = owned(path)
    check(path.is_file() and path.stat().st_size <= 128 * 1024, 'module_record_required')
    return json.loads(path.read_text(encoding='utf-8'))
