def publish(runner):
    """发布两域独立配置；仅首次可组网，恢复已有入口不重建服务。"""
    preparation_record()
    native_health(runner)
    tls = read_record(TLS_PREPARED)
    check(tls.get('status') == 'prepared' and tls.get('source_revision') == SOURCE_REVISION and
          tls.get('certificate_name') == CERTIFICATE_NAME, 'module_tls_not_prepared')
    meta = certificate_metadata(runner)
    check(meta is not None and meta['valid_for_at_least_one_day'], 'module_certificate_not_ready')
    with approved_reload_scope():
        saved, own = live_module_record(runner)
        values = containers(runner)
        gateway = gateway_public_context(runner, values)
        persistent_mounted = gateway_sites_mount_active(runner, gateway)
        baseline = default_identity(runner, gateway)
        protected = protected_snapshot(values)
        previous = public_record() if owned(PUBLIC_STATE).exists() else None
        before_conf = gateway_effective_digest(runner, gateway)
        before_persistent = gateway_persistent_digest(runner, gateway)
        before_marker = snapshot_gateway_sites_marker()
        registered_hashes = (previous.get('conf_sha256'), previous.get('pending_conf_sha256')) if previous else ()
        adopted_wechat = None
        if before_conf is not None and before_conf not in registered_hashes:
            adopted_wechat = reviewed_wechat_gateway_preimage(previous, before_conf, persistent_mounted)
        if before_persistent is not None:
            check(before_persistent in registered_hashes or
                  (adopted_wechat is not None and digest(adopted_wechat) == before_persistent),
                  'unknown_existing_module_persistent_gateway_conf')
        desired = {'element': 'pl-entertainment-element', 'synapse': 'pl-entertainment-synapse'}
        ready = all(EDGE_NETWORK in item['networks'] and desired[item['service']] in
                    (item['networks'][EDGE_NETWORK].get('Aliases') or [])
                    for item in own if item['service'] in desired)
        # 已撤回或失败的回执也属于恢复；缺别名时在写文件前停止，不重建容器。
        check(ready or (previous is None and saved.get('public_entry') is False),
              'module_edge_alias_missing_for_public_recovery')
        directory = owned(ROOT / 'gateway')
        directory.mkdir(mode=0o700, exist_ok=True)
        active = owned(directory / 'active.conf')
        before_source = None
        current_source = b''
        if before_conf is not None:
            current_source = adopted_wechat if adopted_wechat is not None else gateway_source_for(before_conf).read_bytes()
            before_source = owned(directory / ('before-' + before_conf + '.conf'))
            if before_source.exists():
                check(digest(before_source.read_bytes()) == before_conf, 'owned_gateway_backup_changed')
            else:
                write_gateway_artifact(before_source, current_source)
        elif previous and previous.get('conf_sha256'):
            # 持久挂载暂不可用时从已登记前像保留 WeChat，不重新推断路由。
            current_source = gateway_source_for(previous['conf_sha256']).read_bytes()
        content = gateway_fragment(keep_wechat=WECHAT_GATEWAY_LOCATION in current_source)
        next_conf = digest(content)
        next_source = owned(directory / 'candidate.conf')
        write_gateway_artifact(next_source, content)
        edge = owned(ROOT / 'compose.edge.yaml')
        edge_content = read_edge_configuration(edge)
        if edge_content is None:
            edge_content = EDGE_CONFIGURATION
            write_gateway_artifact(edge, edge_content)
        # STATE 可能尚未跟上已经 HUP 的 publishing 回执，不能把旧入口误判为未激活。
        prior_uncertain = bool(previous and (previous.get('status') == 'publishing' or
                                            previous.get('loaded_state_uncertain') is True))
        old_public = (saved.get('public_entry') is True or bool(previous and (
            previous.get('status') in ('publishing', 'published') or
            previous.get('public_entry') is True or previous.get('loaded_state_uncertain') is True)))
        receipt = {'schema': 1, 'project': PROJECT, 'source_revision': SOURCE_REVISION,
                   'status': 'publishing', 'gateway_id': gateway['id'],
                   'gateway_image_id': gateway['image_id'], 'default_identity': baseline,
                   'conf_sha256': before_conf, 'pending_conf_sha256': next_conf,
                   'edge_sha256': digest(edge_content),
                   'temporary_conf_layer': not persistent_mounted,
                   'persistent_gateway_sites_mounted': persistent_mounted,
                   'persistent_conf_path': str(GATEWAY_PERSISTENT_CONF),
                   'public_entry': old_public, 'loaded_state_uncertain': prior_uncertain}
        private_record(PUBLIC_STATE, receipt)
        reload_attempted = False
        web_recreated = False
        failure = None
        result = None
        try:
            if not ready:
                compose(runner, 'native_edge_configuration', ['config', '--quiet'])
                # 只重建新项目的两个 Web 服务；PG、稳定密钥和所有旧站容器均保留。
                compose(runner, 'attach_only_new_web_services_to_edge', [
                    'up', '-d', '--no-deps', '--no-build', '--pull', 'never', '--force-recreate',
                    'element', 'synapse'], timeout=90)
                web_recreated = True
            current = module_containers(runner)
            saved['container_ids'] = {item['service']: item['id'] for item in current}
            private_record(STATE, saved)
            wait_native_health(runner)
            preparation_record()
            assert_gateway_unchanged(runner, gateway, baseline, protected)
            replace_gateway_layer(runner, gateway, next_source, before_conf, next_conf)
            sync_gateway_sites_marker(runner, published=True)
            approved_gateway_reload(runner, gateway, baseline, protected)
            reload_attempted = True
            # HUP 后新 worker 可稍后开始接受连接，只重试明确的旧证书/连接过渡。
            for attempt in range(5):
                try:
                    result = public_health(runner)
                    break
                except OperationError as error:
                    transition = str(error) == 'origin_certificate_not_loaded' or str(error).startswith('module_origin_probe:')
                    check(transition and attempt < 4, str(error))
                    time.sleep(0.4)
            check(result is not None, 'module_public_health_not_confirmed')
            # 只验收本次发布新增的公开别名；旧版健康和续期入口不依赖这个地址。
            suffix = '/config.' + DOMAINS[0] + '.json?cachebuster=1'
            alias = request_status('https://' + DOMAINS[0] + suffix, expected_json=True)
            expected = json.loads(owned(ROOT / 'config/element.json').read_text())
            check(alias == expected, 'public_element_host_config_mismatch')
            result['public_element_host_config_matches'] = True
            assert_gateway_unchanged(runner, gateway, baseline, protected)
            write_gateway_artifact(active, content)
            receipt.update(status='published', conf_sha256=next_conf, public_entry=True,
                           loaded_certificate_identity=certificate_leaf_identity(runner),
                           gateway_recreate_requires_publish=not persistent_mounted,
                           temporary_conf_layer=not persistent_mounted,
                           persistent_gateway_sites_mounted=persistent_mounted,
                           renewal_ready=False, loaded_state_uncertain=False)
            receipt.pop('error', None)
            receipt.pop('recovery_error', None)
            private_record(PUBLIC_STATE, receipt)
            saved.update(public_entry=True, status='running')
            private_record(STATE, saved)
        except (OperationError, OSError) as error:
            failure = str(error) if isinstance(error, OperationError) else 'public_io:' + type(error).__name__
            reload_attempted = reload_attempted or failure.startswith('reload_same_approved_gateway:')
        if failure:
            recovery = None
            try:
                current = module_containers(runner)
                check(all(item['image'] == IMAGES[item['service']] for item in current),
                      'new_module_image_changed_during_public_recovery')
                saved['container_ids'] = {item['service']: item['id'] for item in current}
                private_record(STATE, saved)
                current_hash = gateway_effective_digest(runner, gateway)
                if current_hash == next_conf:
                    replace_gateway_layer(runner, gateway, before_source, next_conf, before_conf)
                else:
                    check(current_hash == before_conf, 'owned_gateway_layer_changed_during_recovery')
                if not persistent_mounted and gateway_persistent_digest(None) != before_persistent:
                    replace_gateway_persistent_conf(
                        gateway_source_for(before_persistent) if before_persistent is not None else None,
                        gateway_persistent_digest(None), before_persistent)
                restore_gateway_sites_marker(before_marker)
                if reload_attempted:
                    approved_gateway_reload(runner, gateway, baseline, protected)
                saved['public_entry'] = old_public
                private_record(STATE, saved)
            except (OperationError, OSError) as error:
                recovery = str(error) if isinstance(error, OperationError) else 'public_recovery_io:' + type(error).__name__
                saved['public_entry'] = old_public or reload_attempted
                private_record(STATE, saved)
            receipt.update(status='pending', public_entry=saved.get('public_entry') is True,
                           error=failure, recovery_error=recovery,
                           loaded_state_uncertain=prior_uncertain or recovery is not None)
            private_record(PUBLIC_STATE, receipt)
            raise OperationError('public_activation:' + failure +
                                 (':recovery:' + recovery if recovery else ':owned_layer_restored'))
    return {'complete': True, 'read_only': False, 'public_entry': True, **result,
            'temporary_conf_layer': not persistent_mounted,
            'persistent_gateway_sites_mounted': persistent_mounted,
            'gateway_recreated': False,
            'gateway_recreate_requires_publish': not persistent_mounted,
            'new_web_services_recreated': web_recreated,
            'default_configuration_changed': False, 'other_services_changed': False,
            'renewal_ready': False, 'native_account_and_message_flow_verified': False}


def retract(runner):
    """仅撤回本模块已登记独立 conf；重新加载仍须旧 owner 批准，不停止旧站。"""
    saved = read_record(STATE)
    check(saved.get('project') == PROJECT and saved.get('stack') == 'matrix' and
          saved.get('source_revision') == SOURCE_REVISION, 'retract_module_record_identity_changed')
    own = module_containers(runner)
    check(all(saved.get('container_ids', {}).get(item['service']) == item['id'] and
              item['image'] == IMAGES[item['service']] for item in own),
          'retract_module_container_or_image_changed')
    with approved_reload_scope():
        values = containers(runner)
        gateway = select(values, 'parallellines', 'nginx')
        persistent_mounted = gateway_sites_mount_active(runner, gateway)
        baseline = default_identity(runner, gateway)
        protected = protected_snapshot(values)
        actual = gateway_effective_digest(runner, gateway)
        before_persistent = gateway_persistent_digest(runner, gateway)
        before_marker = snapshot_gateway_sites_marker()
        if not PUBLIC_STATE.exists():
            check(actual is None and before_persistent is None and saved.get('public_entry') is not True,
                  'unknown_module_public_entry_without_receipt')
            return {'complete': True, 'read_only': True, 'entry_retracted': True, 'already_absent': True}
        receipt = public_record()
        check(gateway['id'] == receipt.get('gateway_id') or persistent_mounted,
              'gateway_recreated_requires_publish_review')
        check(actual is None or actual in (receipt.get('conf_sha256'), receipt.get('pending_conf_sha256')),
              'owned_gateway_layer_changed_before_retract')
        check(before_persistent is None or before_persistent in (receipt.get('conf_sha256'), receipt.get('pending_conf_sha256')),
              'owned_gateway_persistent_changed_before_retract')
        if (actual is None and before_persistent is None and receipt.get('status') == 'retracted' and
                saved.get('public_entry') is not True and receipt.get('loaded_state_uncertain') is not True):
            return {'complete': True, 'read_only': True, 'entry_retracted': True, 'already_absent': True}
        active = None
        if actual is not None:
            active = gateway_source_for(actual)
        elif before_persistent is not None:
            active = gateway_source_for(before_persistent)
        prior_receipt = dict(receipt)
        prior_uncertain = receipt.get('status') == 'publishing' or receipt.get('loaded_state_uncertain') is True
        prior_public = (saved.get('public_entry') is True or actual is not None or
                        receipt.get('status') in ('publishing', 'published') or
                        receipt.get('public_entry') is True or receipt.get('loaded_state_uncertain') is True)
        failure = None
        reloaded = False
        try:
            if actual is not None:
                replace_gateway_layer(runner, gateway, None, actual, None)
            elif before_persistent is not None:
                replace_gateway_persistent_conf(None, before_persistent, None)
            sync_gateway_sites_marker(runner, published=False)
            approved_gateway_reload(runner, gateway, baseline, protected)
            reloaded = True
            assert_gateway_unchanged(runner, gateway, baseline, protected)
            check(gateway_effective_digest(runner, gateway) is None and
                  gateway_persistent_digest(runner, gateway) is None,
                  'owned_gateway_layer_not_retracted')
            receipt.update(status='retracted', public_entry=False, loaded_state_uncertain=False,
                           temporary_conf_layer=not persistent_mounted,
                           persistent_gateway_sites_mounted=persistent_mounted)
            receipt.pop('error', None)
            receipt.pop('recovery_error', None)
            private_record(PUBLIC_STATE, receipt)
            saved['public_entry'] = False
            private_record(STATE, saved)
        except (OperationError, OSError) as error:
            failure = str(error) if isinstance(error, OperationError) else 'retract_io:' + type(error).__name__
            reloaded = reloaded or failure.startswith('reload_same_approved_gateway:')
        if failure:
            recovery = None
            try:
                if actual is not None:
                    replace_gateway_layer(runner, gateway, active, None, actual)
                elif before_persistent is not None and gateway_persistent_digest(None) is None:
                    replace_gateway_persistent_conf(active, None, before_persistent)
                restore_gateway_sites_marker(before_marker)
                if reloaded:
                    approved_gateway_reload(runner, gateway, baseline, protected)
                saved['public_entry'] = prior_public
                private_record(STATE, saved)
            except (OperationError, OSError) as error:
                recovery = str(error) if isinstance(error, OperationError) else 'retract_recovery_io:' + type(error).__name__
            receipt = prior_receipt
            receipt.update(status='pending', public_entry=prior_public, error=failure, recovery_error=recovery,
                           loaded_state_uncertain=prior_uncertain or recovery is not None)
            private_record(PUBLIC_STATE, receipt)
            raise OperationError('public_retraction:' + failure +
                                 (':recovery:' + recovery if recovery else ':owned_layer_restored'))
    return {'complete': True, 'read_only': False, 'entry_retracted': True,
            'other_services_changed': False, 'data_preserved': True}
