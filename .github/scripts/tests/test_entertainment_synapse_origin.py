"""固定 Compose 输入的离线验收：不运行 Docker 或连接远程服务。"""
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch


SOURCE = Path(__file__).resolve().parents[1] / 'entertainment_ops.py'
SPEC = importlib.util.spec_from_file_location('entertainment_ops', SOURCE)
ops = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ops)


class SynapseOriginTests(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(TemporaryDirectory())
        self.root = Path(directory).resolve()
        self.enterContext(patch.object(ops, 'ROOT', self.root))
        self.base = self.root / 'compose.yaml'
        self.base.touch()
        self.edge = self.root / 'compose.edge.yaml'
        self.runner = Mock()

    def test_same_compose_entry_can_validate_and_restore_the_baseline(self):
        for content in (ops.EDGE_CONFIGURATION, ops.SYNAPSE_ORIGIN_EDGE_CONFIGURATION,
                        ops.EDGE_CONFIGURATION):
            self.edge.write_bytes(content)
            self.assertEqual(ops.read_edge_configuration(self.edge), content)
            ops.compose(self.runner, 'config', ['config', '--quiet'])
            self.runner.run.assert_called_once_with('config', [
                'docker', 'compose', '--project-name', ops.PROJECT, '--project-directory', str(self.root),
                '--file', str(self.base), '--file', str(self.edge), 'config', '--quiet',
            ], timeout=60)
            self.runner.reset_mock()

    def test_opt_in_has_only_the_two_fixed_synapse_host_mappings(self):
        expected_block = (b'  synapse:\n    extra_hosts:\n'
                          b'      - "pingxingxian.space:host-gateway"\n'
                          b'      - "api.pingxingxian.space:host-gateway"\n')
        configured = ops.SYNAPSE_ORIGIN_EDGE_CONFIGURATION
        self.assertEqual(configured.count(expected_block), 1)
        self.assertEqual(configured.replace(expected_block, b'  synapse:\n'), ops.EDGE_CONFIGURATION)

    def test_unknown_same_length_overlay_never_reaches_compose(self):
        foreign = ops.SYNAPSE_ORIGIN_EDGE_CONFIGURATION.replace(b'api.pingxingxian', b'xyz.pingxingxian')
        self.edge.write_bytes(foreign)
        with self.assertRaisesRegex(ops.OperationError, 'owned_edge_overlay_changed'):
            ops.compose(self.runner, 'config', ['config', '--quiet'])
        self.runner.run.assert_not_called()

    def test_unpublished_module_keeps_only_the_original_compose(self):
        self.assertIsNone(ops.read_edge_configuration(self.edge))
        ops.compose(self.runner, 'config', ['config', '--quiet'])
        self.assertEqual(self.runner.run.call_args.args[1][-4:],
                         ['--file', str(self.base), 'config', '--quiet'])
