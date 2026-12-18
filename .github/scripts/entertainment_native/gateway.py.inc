def approved_tools_module():
    """只加载逐字节匹配已审公开源码的两个现有模块，不执行未知 installed 代码。"""
    global _TOOLS_MODULE
    sources = {}
    for name, expected in TOOLS_SOURCE_DIGESTS.items():
        path = TOOLS_DIRECTORY / name
        check(path.is_file() and not path.is_symlink() and path.stat().st_size <= 128 * 1024,
              'approved_tools_reload_source_missing')
        source = path.read_bytes()
        check(digest(source) == expected, 'approved_tools_reload_source_identity_mismatch')
        sources[name] = source.decode('utf-8')
    if _TOOLS_MODULE is None:
        managed = types.ModuleType('managed_config')
        managed.__file__ = str(TOOLS_DIRECTORY / 'managed_config.py')
        exec(compile(sources['managed_config.py'], managed.__file__, 'exec'), managed.__dict__)
        previous = sys.modules.get('managed_config')
        sys.modules['managed_config'] = managed
        try:
            module = types.ModuleType('pl_entertainment_approved_tools_tls')
            module.__file__ = str(TOOLS_DIRECTORY / 'tls.py')
            exec(compile(sources['tls.py'], module.__file__, 'exec'), module.__dict__)
        finally:
            if previous is None:
                sys.modules.pop('managed_config', None)
            else:
                sys.modules['managed_config'] = previous
        _TOOLS_MODULE = module
    return _TOOLS_MODULE


def require_approved_reload():
    """复核既有 Main/Tools 认可的配置归属，不能用本次操作前像给未知改动背书。"""
    module = approved_tools_module()
    try:
        allowed = module.configuration_may_reload()
    except module.OperationError as error:
        code = str(error)
        check(False, 'existing_reload_guard:' +
              (code if re.fullmatch('[A-Za-z0-9_:]{1,160}', code) else type(error).__name__))
    check(allowed is True, 'gateway_configuration_not_owned_for_reload')
    return module


@contextlib.contextmanager
def approved_reload_scope():
    """复用既有非阻塞 TLS 锁，与旧 reload 消费者串行；不改它们的配置或状态。"""
    module = require_approved_reload()
    try:
        with module.tls_lock():
            require_approved_reload()
            yield
    except module.OperationError as error:
        code = str(error)
        raise OperationError('existing_tls_lock:' +
                             (code if re.fullmatch('[A-Za-z0-9_:]{1,160}', code) else type(error).__name__)) from None


def public_record():
    """读取本模块入口回执；没有回执不能覆盖同名网关文件。"""
    value = read_record(PUBLIC_STATE)
    check(value.get('project') == PROJECT and value.get('source_revision') == SOURCE_REVISION,
          'public_entry_receipt_identity_changed')
    return value


def default_identity(runner, gateway):
    """绑定 default.conf 原字节、inode 与原只读挂载，不更改任何旧配置。"""
    check(MAIN_CONFIG.is_file() and not MAIN_CONFIG.is_symlink(), 'gateway_default_not_regular')
    check(any(item.get('Source') == str(MAIN_CONFIG) and
              item.get('Destination') == '/etc/nginx/conf.d/default.conf' and item.get('RW') is False
              for item in gateway['mounts']), 'gateway_default_mount_changed')
    stat = MAIN_CONFIG.stat()
    observed = runner.run('gateway_default_bound_inode', [
        'docker', 'exec', gateway['id'], 'stat', '-c', '%d:%i', '/etc/nginx/conf.d/default.conf']).stdout.strip()
    check(observed == str(stat.st_dev) + ':' + str(stat.st_ino), 'gateway_default_inode_changed')
    return {'device': stat.st_dev, 'inode': stat.st_ino, 'sha256': digest(MAIN_CONFIG.read_bytes())}


def gateway_layer_digest(runner, gateway):
    """只对本模块固定文件取前像；拒绝软链、目录或未知文件覆盖。"""
    check(runner.run('owned_gateway_layer_symlink', ['docker', 'exec', gateway['id'], 'test', '-L', GATEWAY_LAYER],
                     accepted=(0, 1)).returncode != 0, 'owned_gateway_layer_symlink')
    exists = runner.run('owned_gateway_layer_present', ['docker', 'exec', gateway['id'], 'test', '-e', GATEWAY_LAYER],
                        accepted=(0, 1)).returncode == 0
    if not exists:
        return None
    check(runner.run('owned_gateway_layer_regular', ['docker', 'exec', gateway['id'], 'test', '-f', GATEWAY_LAYER],
                     accepted=(0, 1)).returncode == 0, 'owned_gateway_layer_not_regular')
    value = runner.run('owned_gateway_layer_identity', ['docker', 'exec', gateway['id'], 'sha256sum', GATEWAY_LAYER]).stdout.split()[0]
    check(re.fullmatch('[0-9a-f]{64}', value), 'owned_gateway_layer_identity_invalid')
    return value


def ensure_gateway_sites_directory():
    """验证或初始化共享网关宿主机持久站点目录，拒绝任一级软链。"""
    for item in (GATEWAY_SITES_DIR, *GATEWAY_SITES_DIR.parents):
        check(not item.is_symlink(), 'gateway_sites_path_symlink')
    if not GATEWAY_SITES_DIR.exists():
        GATEWAY_SITES_DIR.mkdir(parents=True, mode=0o755)
    check(GATEWAY_SITES_DIR.is_dir(), 'gateway_sites_dir_not_regular')
    return GATEWAY_SITES_DIR


def gateway_sites_mount_active(runner, gateway):
    """检查当前网关容器是否已只读挂载 sites.d 与引导 include 文件，并核对宿主机 inode。"""
    mounts = {(item.get('Source'), item.get('Destination'), item.get('RW')) for item in gateway['mounts']}
    has_dir = (str(GATEWAY_SITES_DIR), '/etc/nginx/sites.d', False) in mounts
    has_inc = (str(GATEWAY_INCLUDE_SOURCE), GATEWAY_INCLUDE_CONTAINER, False) in mounts
    check(has_dir == has_inc, 'gateway_sites_partial_mount_invalid')
    if not has_dir:
        return False
    check(GATEWAY_INCLUDE_SOURCE.is_file() and not GATEWAY_INCLUDE_SOURCE.is_symlink(),
          'gateway_sites_include_source_not_regular')
    inc_stat = GATEWAY_INCLUDE_SOURCE.stat()
    observed_inc = runner.run('gateway_sites_include_bound_inode', [
        'docker', 'exec', gateway['id'], 'stat', '-c', '%d:%i', GATEWAY_INCLUDE_CONTAINER]).stdout.strip()
    check(observed_inc == f'{inc_stat.st_dev}:{inc_stat.st_ino}', 'gateway_sites_include_inode_changed')
    return True


def gateway_persistent_digest(runner, gateway=None):
    """只对宿主机持久 sites.d 内本模块文件取摘要；网关已挂载时同步核对容器只读绑定 inode。"""
    if not GATEWAY_SITES_DIR.exists():
        check(not GATEWAY_SITES_DIR.is_symlink(), 'gateway_sites_path_symlink')
        return None
    ensure_gateway_sites_directory()
    check(not GATEWAY_PERSISTENT_CONF.is_symlink(), 'owned_gateway_persistent_symlink')
    if not GATEWAY_PERSISTENT_CONF.exists():
        if gateway is not None and gateway_sites_mount_active(runner, gateway):
            absent = runner.run('owned_gateway_persistent_container_absent', [
                'docker', 'exec', gateway['id'], 'test', '!', '-e', GATEWAY_CONTAINER_CONF], accepted=(0, 1))
            check(absent.returncode == 0, 'owned_gateway_persistent_mount_desync')
        return None
    check(GATEWAY_PERSISTENT_CONF.is_file() and 0 < GATEWAY_PERSISTENT_CONF.stat().st_size <= 64 * 1024,
          'owned_gateway_persistent_not_regular')
    value = digest(GATEWAY_PERSISTENT_CONF.read_bytes())
    if gateway is not None and gateway_sites_mount_active(runner, gateway):
        st = GATEWAY_PERSISTENT_CONF.stat()
        observed = runner.run('owned_gateway_persistent_bound_inode', [
            'docker', 'exec', gateway['id'], 'stat', '-c', '%d:%i', GATEWAY_CONTAINER_CONF]).stdout.strip()
        check(observed == f'{st.st_dev}:{st.st_ino}', 'owned_gateway_persistent_inode_mismatch')
    return value


def verify_gateway_sites_host(runner, *, require_published=False):
    """纯 Python 3 静态校验宿主机 sites.d（不依赖宿主机安装 Node），发布态强制验证两域唯一归属。"""
    ensure_gateway_sites_directory()
    if GATEWAY_INCLUDE_SOURCE.exists() or GATEWAY_INCLUDE_SOURCE.is_symlink():
        check(GATEWAY_INCLUDE_SOURCE.is_file() and not GATEWAY_INCLUDE_SOURCE.is_symlink(),
              'gateway_sites_include_source_missing')
        non_comment = [line.strip() for line in GATEWAY_INCLUDE_SOURCE.read_text(encoding='utf-8').splitlines()
                       if line.strip() and not line.strip().startswith('#')]
        check(non_comment == ['include /etc/nginx/sites.d/*.conf;'],
              'gateway_include_file_unexpected_content')
    protected_domains = {'pingxingxian.space', 'www.pingxingxian.space', '_'}
    safe_name_re = re.compile(r'^[a-z0-9][a-z0-9._-]*\.conf$')
    server_name_re = re.compile(r'\bserver_name\s+([^;]+);')
    domain_owners = {}
    file_domain_sets = {}
    checked_files = []
    for entry in sorted(GATEWAY_SITES_DIR.iterdir(), key=lambda item: item.name):
        name = entry.name
        if not name.endswith('.conf') or name == '00-include-sites.conf':
            continue
        check(safe_name_re.fullmatch(name) is not None, 'unsafe_site_filename:' + name)
        check(not entry.is_symlink() and entry.is_file(), 'site_file_must_be_regular:' + name)
        cleaned = re.sub(r'#[^\n]*', '', entry.read_text(encoding='utf-8'))
        names = [token.lower() for match in server_name_re.finditer(cleaned)
                 for token in match.group(1).strip().split() if token]
        check(bool(names), 'site_file_missing_server_name:' + name)
        for domain in names:
            check(domain not in protected_domains, 'site_file_hijacks_core_domain:' + name)
            existing = domain_owners.get(domain)
            check(not existing or existing == name, 'duplicate_server_name:' + domain)
            domain_owners[domain] = name
        unique = list(dict.fromkeys(names))
        file_domain_sets[name] = set(unique)
        checked_files.append({'file': name, 'server_names': unique})
    if require_published:
        check(bool(domain_owners), 'gateway_sites_no_active_routes')
        actual_set = file_domain_sets.get(GATEWAY_CONF_NAME)
        check(actual_set is not None, 'required_route_file_missing:' + GATEWAY_CONF_NAME)
        expected_set = {d.lower() for d in DOMAINS}
        for domain in expected_set:
            check(domain_owners.get(domain) == GATEWAY_CONF_NAME,
                  'required_route_domain_not_owned:' + domain)
        check(actual_set == expected_set, 'required_route_unexpected_domain:' + GATEWAY_CONF_NAME)
    return {'ok': True, 'site_files': checked_files, 'domain_count': len(domain_owners)}


def snapshot_gateway_sites_marker():
    """读取启用标记前像，供写失败时精确回滚，不篡改其他站点契约。"""
    for item in (GATEWAY_SITES_MARKER, *GATEWAY_SITES_MARKER.parents):
        check(not item.is_symlink(), 'gateway_sites_marker_symlink')
    if not GATEWAY_SITES_MARKER.exists():
        return None
    check(GATEWAY_SITES_MARKER.is_file() and GATEWAY_SITES_MARKER.stat().st_size <= 16 * 1024,
          'gateway_sites_marker_invalid')
    return GATEWAY_SITES_MARKER.read_bytes()


def restore_gateway_sites_marker(previous):
    """将 gateway-sites-enabled 精确恢复为操作前状态。"""
    for item in (GATEWAY_SITES_MARKER, *GATEWAY_SITES_MARKER.parents):
        check(not item.is_symlink(), 'gateway_sites_marker_symlink')
    if previous is None:
        if GATEWAY_SITES_MARKER.exists():
            GATEWAY_SITES_MARKER.unlink()
        return
    GATEWAY_SITES_MARKER.parent.mkdir(parents=True, exist_ok=True)
    temporary = GATEWAY_SITES_MARKER.with_name(GATEWAY_SITES_MARKER.name + '.restore-' + secrets.token_hex(8))
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(previous)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, GATEWAY_SITES_MARKER)


def sync_gateway_sites_marker(runner, *, published):
    """同步 .deployment/gateway-sites-enabled；撤回最后一个站点时移除标记，有其他站点时保留标记。"""
    previous = snapshot_gateway_sites_marker()
    lines = []
    if previous is not None:
        for raw in previous.decode('utf-8').splitlines():
            line = raw.strip()
            if not line or line.startswith('#'):
                continue
            if line.split('=', 1)[0].strip() == GATEWAY_CONF_NAME:
                continue
            lines.append(line)
    if published:
        lines.append(GATEWAY_REQUIRED_ROUTE)
    summary = verify_gateway_sites_host(runner, require_published=published)
    if not published and summary.get('domain_count', 0) == 0 and not lines:
        if GATEWAY_SITES_MARKER.exists():
            GATEWAY_SITES_MARKER.unlink()
        return
    GATEWAY_SITES_MARKER.parent.mkdir(parents=True, exist_ok=True)
    payload = ('\n'.join(lines) + ('\n' if lines else '')).encode('utf-8')
    temporary = GATEWAY_SITES_MARKER.with_name(GATEWAY_SITES_MARKER.name + '.new-' + secrets.token_hex(8))
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(payload)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, GATEWAY_SITES_MARKER)


def gateway_effective_digest(runner, gateway):
    """返回当前网关实际生效的 Tavern/Matrix 配置摘要；禁止容器层与持久层同时存留两份配置。"""
    persistent_mounted = gateway_sites_mount_active(runner, gateway)
    persistent_hash = gateway_persistent_digest(runner, gateway)
    layer_hash = gateway_layer_digest(runner, gateway)
    if persistent_mounted:
        check(layer_hash is None, 'duplicate_gateway_container_and_persistent_layer')
        return persistent_hash
    if persistent_hash is not None and layer_hash is not None:
        check(persistent_hash == layer_hash, 'divergent_gateway_container_and_persistent_layer')
    return layer_hash


def gateway_public_context(runner, values):
    """核当前网关和已有 edge，不改变网关网络，拒绝其它配置已占用两个域名。"""
    gateway = select(values, 'parallellines', 'nginx')
    chat = select(values, 'pl-official-candidate-20261030', 'openwebui')
    check(gateway['running'] and EDGE_NETWORK in gateway['networks'] and EDGE_NETWORK in chat['networks'],
          'approved_shared_edge_changed')
    persistent_mounted = gateway_sites_mount_active(runner, gateway)
    allowed_files = {GATEWAY_CONTAINER_CONF} if persistent_mounted else {GATEWAY_LAYER}
    raw = runner.run('gateway_http_include_and_domain_ownership', ['docker', 'exec', gateway['id'], 'nginx', '-T']).stdout
    check(re.search(r'^\s*include\s+/etc/nginx/conf\.d/\*\.conf;', raw, re.M), 'gateway_conf_d_include_missing')
    if persistent_mounted:
        check(re.search(r'^\s*include\s+/etc/nginx/sites\.d/\*\.conf;', raw, re.M), 'gateway_sites_d_include_missing')
    current_file = ''
    for line in raw.splitlines():
        header = re.match(r'^# configuration file ([^:]+):$', line)
        if header:
            current_file = header.group(1)
        match = re.match(r'^\s*server_name\s+([^;]+);', line)
        if match and current_file not in allowed_files:
            names = {name.strip('"\'') for name in match.group(1).split()}
            check(not names.intersection(DOMAINS), 'module_domain_already_owned_by_other_configuration')
    return gateway


def gateway_with_wechat(content):
    """用唯一的 Matrix 管理接口规则定位 WeChat 已发布的固定附加段。"""
    check(content.count(MATRIX_ADMIN_LOCATION) == 1 and
          WECHAT_GATEWAY_LOCATION not in content, 'wechat_gateway_insert_anchor_changed')
    return content.replace(MATRIX_ADMIN_LOCATION, WECHAT_GATEWAY_LOCATION + MATRIX_ADMIN_LOCATION, 1)


def gateway_fragment(*, keep_wechat=False):
    """只生成两个域的原生代理；Matrix 原始 URI、查询串、认证与长轮询均透传。"""
    content = ('''# parallellines-entertainment-owned matrix-element
map $http_upgrade $pl_entertainment_connection {
    default upgrade;
    '' close;
}
# 只给首页预连 Matrix；脚本预加载随实际 Element 构建生成，不在网关写死版本。
map $uri $pl_tavern_startup_links {
    default "";
    / "<https://matrix.pingxingxian.space>; rel=preconnect; crossorigin";
}
# 仅无参数首页提前读取原生发现必用的公开 versions。回调不加预读，客户端仍按原路径校验。
map $request_uri $pl_tavern_entry_links {
    default $pl_tavern_startup_links;
    / "$pl_tavern_startup_links, <https://matrix.pingxingxian.space/_matrix/client/versions>; rel=preload; as=fetch; crossorigin=anonymous";
}
# Element 会同时查域名配置与通用配置；两个地址复用同一份配置并保留查询串。
map $uri $pl_tavern_element_uri {
    default $request_uri;
    /config.tavern.pingxingxian.space.json /config.json$is_args$args;
}
server {
    listen 80;
    server_name tavern.pingxingxian.space matrix.pingxingxian.space;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot;
        default_type text/plain;
        try_files $uri =404;
    }
    location / { return 301 https://$host$request_uri; }
}
server {
    listen 443 ssl;
    http2 on;
    server_name tavern.pingxingxian.space;
    ssl_certificate /etc/letsencrypt/live/parallellines-entertainment/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/parallellines-entertainment/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    resolver 127.0.0.11 valid=10s ipv6=off;
    set $pl_entertainment_element pl-entertainment-element:80;
    access_log off;
    add_header Link $pl_tavern_entry_links;
    location / {
        proxy_pass http://$pl_entertainment_element$pl_tavern_element_uri;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $pl_entertainment_connection;
    }
}
server {
    listen 443 ssl;
    http2 on;
    server_name matrix.pingxingxian.space;
    ssl_certificate /etc/letsencrypt/live/parallellines-entertainment/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/parallellines-entertainment/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    resolver 127.0.0.11 valid=10s ipv6=off;
    set $pl_entertainment_synapse pl-entertainment-synapse:8008;
    client_max_body_size 50M;
    access_log off;
    location = /.well-known/matrix/client {
        default_type application/json;
        add_header Access-Control-Allow-Origin "*" always;
        return 200 '{"m.homeserver":{"base_url":"https://matrix.pingxingxian.space"}}';
    }
    location = /.well-known/matrix/server {
        default_type application/json;
        return 200 '{"m.server":"matrix.pingxingxian.space:443"}';
    }
    location ~ ^/_synapse/admin(?:/|$) { return 404; }
    location ~ ^/(?:_matrix|_synapse/client)(?:/|$) {
        proxy_pass http://$pl_entertainment_synapse$request_uri;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Authorization $http_authorization;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $pl_entertainment_connection;
        proxy_buffering off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
    location / { return 404; }
}
''').encode()
    return gateway_with_wechat(content) if keep_wechat else content


def reviewed_wechat_gateway_preimage(previous, exposed_hash, persistent_mounted):
    """仅认可 WeChat 发布保存的原始前像加固定单段；其他网关偏移仍拒绝。"""
    check(persistent_mounted and previous is not None and previous.get('status') == 'published'
          and previous.get('loaded_state_uncertain') is not True, 'unknown_existing_module_gateway_layer')
    check(not any(path.is_symlink() for path in (WECHAT_GATEWAY_BEFORE, *WECHAT_GATEWAY_BEFORE.parents))
          and WECHAT_GATEWAY_BEFORE.is_file() and WECHAT_GATEWAY_BEFORE.stat().st_uid == 0
          and 0 < WECHAT_GATEWAY_BEFORE.stat().st_size <= 64 * 1024, 'unverified_wechat_gateway_backup')
    before = WECHAT_GATEWAY_BEFORE.read_bytes()
    check(digest(before) == previous.get('conf_sha256'), 'wechat_gateway_backup_not_registered')
    candidate = gateway_with_wechat(before)
    check(digest(candidate) == exposed_hash, 'unknown_existing_module_gateway_layer')
    return candidate


EDGE_CONFIGURATION = b'''services:
  element:
    networks:
      edge:
        aliases: [pl-entertainment-element]
  synapse:
    networks:
      edge:
        aliases: [pl-entertainment-synapse]
networks:
  edge:
    external: true
    name: pl-official-candidate-20261030_default
'''
# 同机生产显式启用；只给 Synapse 的身份桥和模型网关加解析映射，沿用原 Compose 路径及 HTTPS。
SYNAPSE_ORIGIN_EDGE_CONFIGURATION = EDGE_CONFIGURATION.replace(
    b'  synapse:\n',
    b'  synapse:\n    extra_hosts:\n'
    b'      - "pingxingxian.space:host-gateway"\n'
    b'      - "api.pingxingxian.space:host-gateway"\n',
    1,
)


def write_gateway_artifact(path, content):
    """将已审核的公开代理/edge 材料保留在本项目私有目录，不写旧配置。"""
    path = owned(path)
    temporary = owned(path.with_name(path.name + '.new-' + secrets.token_hex(8)))
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(content)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)


def gateway_source_for(expected):
    """只在已登记的 active/candidate/前像三类自有材料中寻找匹配源，支持中断后恢复。"""
    check(re.fullmatch('[0-9a-f]{64}', expected or ''), 'owned_gateway_source_identity_invalid')
    for name in ('active.conf', 'candidate.conf', 'before-' + expected + '.conf'):
        path = owned(ROOT / 'gateway' / name)
        if path.is_file() and path.stat().st_size <= 64 * 1024 and digest(path.read_bytes()) == expected:
            return path
    raise OperationError('owned_gateway_source_preimage_missing')


def certificate_leaf_identity(runner):
    """只取本模块公开叶证书身份，与实际源站 SNI 握手比较，不读取私钥。"""
    path = CERTIFICATE_ROOT / 'live' / CERTIFICATE_NAME / 'fullchain.pem'
    value = runner.run('module_public_leaf_identity', ['openssl', 'x509', '-in', str(path),
                       '-noout', '-fingerprint', '-sha256']).stdout.partition('=')[2].strip().replace(':', '').lower()
    check(re.fullmatch('[0-9a-f]{64}', value), 'module_public_leaf_identity_invalid')
    return value


class OriginHTTPS(http.client.HTTPSConnection):
    """对本机源站做真实 SNI/CA 验证，不把 Cloudflare 边缘证书误认为源站证书。"""

    def connect(self):
        with socket.create_connection(('127.0.0.1', 443), timeout=self.timeout) as raw:
            self.sock = ssl.create_default_context().wrap_socket(raw, server_hostname=self.host)


def origin_response(domain, path, expected_leaf):
    """只读两个固定域的有限源站响应；保留真实证书验证，不输出响应正文。"""
    check(domain in DOMAINS and path.startswith('/'), 'origin_probe_outside_scope')
    connection = OriginHTTPS(domain, timeout=6)
    try:
        connection.connect()
        check(digest(connection.sock.getpeercert(binary_form=True)) == expected_leaf, 'origin_certificate_not_loaded')
        connection.request('GET', path, headers={'Host': domain, 'User-Agent': 'ParallelLines-Matrix-Origin'})
        response = connection.getresponse()
        body = response.read(65537)
        check(len(body) <= 65536, 'origin_response_bound')
        return response.status, body, dict(response.getheaders())
    except (OSError, http.client.HTTPException) as error:
        raise OperationError('module_origin_probe:' + type(error).__name__) from None
    finally:
        connection.close()


def public_health(runner):
    """核源站已加载新证书/路由，再核两个公网 HTTPS 入口；不登录或发送聊天。"""
    meta = certificate_metadata(runner)
    check(meta is not None and meta['valid_for_at_least_one_day'], 'public_module_certificate_not_ready')
    leaf = certificate_leaf_identity(runner)
    expected = json.loads(owned(ROOT / 'config/element.json').read_text())
    status, body, _ = origin_response(DOMAINS[0], '/config.json', leaf)
    check(status == 200 and response_json(body) == expected, 'origin_element_homeserver_mismatch')
    status, body, headers = origin_response(DOMAINS[1], '/_matrix/client/versions', leaf)
    check(status == 200 and response_json(body).get('versions'), 'origin_matrix_client_versions_failed')
    check(any(key.lower() == 'access-control-allow-origin' and value == '*'
              for key, value in headers.items()), 'origin_native_matrix_cors_missing')
    status, _, _ = origin_response(DOMAINS[1], '/_synapse/admin/v1/server_version', leaf)
    check(status == 404, 'origin_admin_api_not_blocked')
    remote_element = request_status('https://' + DOMAINS[0] + '/config.json', expected_json=True)
    check(remote_element == expected, 'public_element_homeserver_mismatch')
    remote_matrix = request_status('https://' + DOMAINS[1] + '/_matrix/client/versions', expected_json=True)
    check(remote_matrix.get('versions'), 'public_matrix_client_versions_failed')
    check(certificate_leaf_identity(runner) == leaf, 'module_certificate_changed_during_public_probe')
    return {'origin_certificate_loaded': True, 'public_element_https': True,
            'public_matrix_https': True, 'native_matrix_cors': True, 'admin_api_blocked': True}


def response_json(body):
    """把固定原生探针的非 JSON/非对象响应转为明确失败，不把 HTML 回退当成功。"""
    try:
        value = json.loads(body)
    except (ValueError, UnicodeError):
        raise OperationError('public_native_response_not_json') from None
    check(isinstance(value, dict), 'public_native_response_not_object')
    return value


def health(runner):
    """原生健康与已登记公网入口一起核对；没有公网发布记录时只读内部服务。"""
    result = native_health(runner)
    if STATE.exists() and read_record(STATE).get('public_entry') is True:
        values = containers(runner)
        gateway = select(values, 'parallellines', 'nginx')
        persistent_mounted = gateway_sites_mount_active(runner, gateway)
        result.update(public_health(runner), public_entry=True,
                      temporary_conf_layer=not persistent_mounted,
                      persistent_gateway_sites_mounted=persistent_mounted)
    else:
        result['public_entry'] = False
    return result


def live_module_record(runner):
    """绑定原生部署记录与当前三个官方容器，不接管换镜像或换身份的新实例。"""
    saved = read_record(STATE)
    check(saved.get('project') == PROJECT and saved.get('stack') == 'matrix' and
          saved.get('source_revision') == SOURCE_REVISION, 'live_module_record_identity_changed')
    values = module_containers(runner)
    check(len(values) == 3, 'live_module_service_count_changed')
    check(all(saved.get('container_ids', {}).get(item['service']) == item['id'] and
              item['image'] == IMAGES[item['service']] for item in values),
          'live_module_container_or_image_changed')
    return saved, values


def assert_gateway_unchanged(runner, gateway, baseline, protected):
    """每次 reload 前后重核旧配置/容器身份；旧站的陌生变化不能由本任务接管。"""
    assert_protected(runner, protected)
    current = select(containers(runner), 'parallellines', 'nginx')
    check(current['id'] == gateway['id'] and default_identity(runner, current) == baseline,
          'gateway_identity_or_default_changed_outside_module')


def replace_gateway_persistent_conf(source, expected, replacement):
    """CAS 原子替换或撤回宿主机 sites.d 内本模块路由文件，严禁向只读挂载执行 docker cp。"""
    ensure_gateway_sites_directory()
    actual = gateway_persistent_digest(None)
    check(actual in (expected, None) if replacement is not None else actual == expected,
          'owned_gateway_persistent_preimage_changed')
    if replacement is None:
        if GATEWAY_PERSISTENT_CONF.exists():
            GATEWAY_PERSISTENT_CONF.unlink()
    else:
        check(source is not None and source.is_file() and digest(source.read_bytes()) == replacement,
              'owned_gateway_source_changed')
        temporary = GATEWAY_PERSISTENT_CONF.with_name(GATEWAY_CONF_NAME + '.new-' + secrets.token_hex(8))
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
        with os.fdopen(fd, 'wb') as stream:
            stream.write(source.read_bytes())
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, GATEWAY_PERSISTENT_CONF)
    check(gateway_persistent_digest(None) == replacement, 'owned_gateway_persistent_write_not_confirmed')


def replace_gateway_layer(runner, gateway, source, expected, replacement):
    """写宿主机持久 sites.d 并按当前网关挂载状态处理；已挂载 sites.d 时绝不写容器层。"""
    persistent_mounted = gateway_sites_mount_active(runner, gateway)
    layer_actual = gateway_layer_digest(runner, gateway)
    if persistent_mounted:
        check(layer_actual is None, 'duplicate_gateway_container_and_persistent_layer')
        replace_gateway_persistent_conf(source, expected, replacement)
        check(gateway_persistent_digest(runner, gateway) == replacement,
              'owned_gateway_persistent_mount_write_not_confirmed')
        return
    check(layer_actual == expected, 'owned_gateway_layer_preimage_changed')
    replace_gateway_persistent_conf(source, expected, replacement)
    if replacement is None:
        if expected is not None:
            runner.run('remove_only_owned_gateway_layer', ['docker', 'exec', gateway['id'], 'rm', '--', GATEWAY_LAYER])
    else:
        check(source.is_file() and digest(source.read_bytes()) == replacement, 'owned_gateway_source_changed')
        runner.run('copy_only_owned_gateway_layer', ['docker', 'cp', str(source), gateway['id'] + ':' + GATEWAY_LAYER])
    check(gateway_layer_digest(runner, gateway) == replacement, 'owned_gateway_layer_write_not_confirmed')


def approved_gateway_reload(runner, gateway, baseline, protected):
    """仅在旧配置仍获既有 owner 批准且全局 nginx-t 通过时，向同一网关发送 reload。"""
    assert_gateway_unchanged(runner, gateway, baseline, protected)
    require_approved_reload()
    runner.run('gateway_configuration_test', ['docker', 'exec', gateway['id'], 'nginx', '-t'])
    require_approved_reload()
    assert_gateway_unchanged(runner, gateway, baseline, protected)
    runner.run('reload_same_approved_gateway', ['docker', 'exec', gateway['id'], 'nginx', '-s', 'reload'])


def wait_native_health(runner, seconds=150):
    """只等待本次两个新服务接 edge 后恢复，不重启或轮询修复其它系统。"""
    deadline = min(runner.end - 30, time.monotonic() + seconds)
    while time.monotonic() < deadline:
        try:
            return native_health(runner)
        except OperationError as error:
            transient = str(error) in ('module_not_fully_running', 'module_container_unhealthy')
            check(transient or str(error).startswith('health_transport:'), str(error))
            time.sleep(3)
    raise OperationError('native_edge_startup_health_deadline')
