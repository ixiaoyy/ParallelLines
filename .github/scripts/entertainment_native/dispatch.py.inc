def main(arguments):
    report = {'operation': arguments[0] if arguments else 'rejected', 'complete': False, 'errors': []}
    renewal_attempt = False
    try:
        check(len(arguments) == 1 and arguments[0] in OPERATIONS, 'unsupported_fixed_operation')
        # 私有本地恢复脚本可独立执行，但须保持安装时已审 source 与 root 权限。
        if Path(globals().get('__file__', '')).absolute() == RUNTIME_PROGRAM:
            verify_runtime_program()
        runner = Runner(850 if arguments[0] == 'prepare' else 420 if arguments[0] in ('deploy', 'prepare-tls', 'publish', 'renew', 'scheduled-renew') else 240 if arguments[0] == 'install-renewal' else 180)
        if arguments[0] in ('renew', 'scheduled-renew'):
            renewal_record()
            private_record(RENEWAL_LAST, {'operation': arguments[0], 'complete': False,
                                         'stage': 'running', 'started_at': int(time.time())})
            renewal_attempt = True
        report.update({'inventory': inventory, 'prepare': prepare, 'deploy': deploy,
                       'bootstrap': bootstrap, 'prepare-tls': prepare_tls,
                       'publish': publish, 'retract': retract, 'install-renewal': install_renewal,
                       'renew': renew, 'scheduled-renew': lambda value: renew(value, scheduled=True),
                       'renewal-status': renewal_status, 'health': health, 'stop': stop}[arguments[0]](runner))
    except OperationError as error:
        report['errors'].append(str(error))
        if isinstance(error, TLSPreparationError):
            report.update(http01_checks=error.checks, certificate_command_invoked=error.command_invoked,
                          gateway_configuration_changed=False, gateway_reloaded=False)
    except Exception as error:
        report['errors'].append('entertainment_operation:' + type(error).__name__)
    if renewal_attempt and not report['complete']:
        # 失败也记录 pending，保留本轮已观察到的证书变更，不把 timer 或旧成功当本轮成功。
        try:
            last = read_record(RENEWAL_LAST)
            last.update(complete=False, pending=True, operation=arguments[0], errors=report['errors'],
                        finished_at=int(time.time()))
            private_record(RENEWAL_LAST, last)
        except (OperationError, OSError, ValueError) as error:
            report['errors'].append('renewal_failure_record:' + type(error).__name__)
    print(json.dumps(report, ensure_ascii=True, sort_keys=True))
    return 0 if report['complete'] else 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
