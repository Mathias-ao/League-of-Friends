"""Catalog admission, historical selection and new-ID consumer regressions."""
from pathlib import Path
import sys
import unittest
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from canonical_io import read_json
from statistics_projector import ENTITY_CATALOG, ENTITY_CATALOG_185872, ENTITY_CATALOG_188329, select_entity_catalog
import hashlib
import re
from military_statistics import _military_class, _unit_cost
from opening_statistics import _first_military_unit
from fixture_support import export_fixture, header
from analysis_dataset import build_analysis_dataset
from statistics_projector import project_statistics_from_analysis


class EntityCatalogTests(unittest.TestCase):
    def setUp(self):
        self.catalog = read_json(ENTITY_CATALOG_185872)

    def test_exact_build_selection_and_historical_fallback(self):
        for build in (None, 180059, 185871, 185873, 188328, 188330, '188329'):
            self.assertEqual(select_entity_catalog({'source': {'gameBuild': build}}), ENTITY_CATALOG)
        self.assertEqual(select_entity_catalog({'source': {'gameBuild': 185872}}), ENTITY_CATALOG_185872)
        self.assertEqual(select_entity_catalog({'source': {'gameBuild': 188329}}), ENTITY_CATALOG_188329)

    def test_188329_snapshot_is_build_exact_and_bound_to_functions(self):
        catalog = read_json(ENTITY_CATALOG_188329)
        self.assertEqual(catalog['schemaVersion'], 'AOF_ENTITY_CATALOG_V1_2')
        self.assertEqual(catalog['referenceGameBuild'], 188329)
        self.assertEqual(catalog['source']['commit'], 'e56728e76b7d08301fba7b18d5f16bc8554c109a')
        # Same object identities as 185872; only reviewed reference costs may differ.
        for section in ('units', 'technologies', 'buildings'):
            self.assertEqual(set(catalog[section]), set(self.catalog[section]))
        # Functions pins each build-exact file hash; a regenerated file must update both.
        taxonomy = (Path(__file__).resolve().parents[2] / 'functions/src/engines/personalityV1/livingMilitaryTaxonomy.ts').read_text()
        pins = dict(re.findall(r"(\d{6}):'([0-9a-f]{64})'", taxonomy))
        for build, path in ((185872, ENTITY_CATALOG_185872), (188329, ENTITY_CATALOG_188329)):
            self.assertEqual(pins[str(build)], hashlib.sha256(path.read_bytes()).hexdigest())

    def test_compact_cache_preserves_build_and_explicit_catalog_override(self):
        fixture_header = header()
        fixture_header['de']['build'] = 185872
        with tempfile.TemporaryDirectory() as temporary:
            _, bundle, _ = export_fixture(Path(temporary), fixture_header=fixture_header)
            analysis = build_analysis_dataset(bundle, validate=False)
            self.assertEqual(analysis['manifest']['source']['gameBuild'], 185872)
            result = project_statistics_from_analysis(analysis)
            self.assertEqual(result['entityCatalogVersion'], 'AOF_ENTITY_CATALOG_V1_2')
            legacy = project_statistics_from_analysis(analysis, catalog_path=ENTITY_CATALOG)
            self.assertEqual(legacy['entityCatalogVersion'], 'AOF_ENTITY_CATALOG_V1_1')

    def test_new_units_have_names_costs_and_military_roles(self):
        for raw_id in (2700, 2701, 2703, 2704, 2705, 2706, 2708, 2709, 2711, 2712):
            row = self.catalog['units'][str(raw_id)]
            self.assertTrue(row['name'])
            self.assertGreater(_unit_cost(self.catalog, raw_id), 0)
            self.assertIn('land_military', row['roleKeys'])
        self.assertEqual(_military_class(self.catalog, 2708, 82), 'cavalry')
        self.assertEqual(_military_class(self.catalog, 2703, 82), 'infantry')
        first = _first_military_unit([{'unitId': 2700, 'atMs': 1000,
                                      'requestedAmountPositive': 1}], self.catalog)
        self.assertEqual(first['unit']['rawId'], 2700)

    def test_188329_gate_foundations_are_priced_from_game_data_only(self):
        catalog = read_json(ENTITY_CATALOG_188329)
        source = catalog['gameDataSource']
        extract_path = Path(__file__).resolve().parents[1] / 'entity-catalog' / 'game-data-188329-gate-foundations.json'
        self.assertEqual(source['sha256'], hashlib.sha256(extract_path.read_bytes()).hexdigest())
        self.assertEqual(source['pricedBuildingIds'], [488, 490, 491, 665, 666, 673, 674, 796, 800, 804])
        for raw_id, cost in (('490', {'Stone': 30}), ('673', {'Stone': 30}), ('796', {'Wood': 30}), ('804', {'Wood': 30})):
            row = catalog['buildings'][raw_id]
            self.assertEqual(row['cost'], cost)
            self.assertEqual(row['fieldProvenance']['cost'], 'game_data')
        # Primary-priced orientations keep their pinned source; built gate parts stay unpriced.
        self.assertNotIn('cost', catalog['buildings']['487']['fieldProvenance'])
        for raw_id in ('63', '64', '88', '659'):
            self.assertNotIn('cost', catalog['buildings'][raw_id])
        extract = read_json(extract_path)
        self.assertEqual(extract['catalogueCostCheck']['mismatches'], [])
        self.assertGreater(extract['catalogueCostCheck']['checked'], 600)

    def test_upgrade_and_building_ids_resolve_without_inventing_costs(self):
        row = self.catalog['technologies']['100']
        self.assertEqual(row['upgradesUnitId'], 24)
        self.assertEqual(row['researchTime'], 35)
        self.assertEqual(self.catalog['buildings']['82']['name'], 'Castle')
        for raw_id in ('490', '673'):
            row = self.catalog['buildings'][raw_id]
            self.assertEqual(row['airef']['deApplicability'], 1)
            self.assertNotIn('cost', row)

    def test_upgraded_warships_are_military_but_economic_ships_are_not(self):
        for raw_id in (21, 442, 532, 1103, 1104, 1105):
            # Siege Tower is a land siege unit despite the nearby ship IDs.
            expected = 'siege' if raw_id == 1105 else 'warships'
            self.assertEqual(_military_class(self.catalog, raw_id, None), expected)
        for raw_id in (13, 17):
            self.assertIsNone(_military_class(self.catalog, raw_id, 45))
        self.assertEqual(_military_class(self.catalog, 545, 45), 'navalSupport')

    def test_conflicting_elite_ids_use_current_primary_upgrade_links(self):
        for elite, base in ((2706, 2705), (2709, 2708), (1961, 1959)):
            row = self.catalog['units'][str(elite)]
            self.assertEqual(row['roleSource']['baseUnitId'], base)
            self.assertNotIn('airef', row)
            self.assertTrue(row['roleKeys'])

    def test_reference_classes_are_not_replay_observed_classes(self):
        for section in ('buildings', 'units'):
            for row in self.catalog[section].values():
                self.assertNotIn('classId', row)
                if 'airef' in row:
                    self.assertEqual(row['airef']['deApplicability'], 1)
                    self.assertEqual(row['airef']['sourceTablePath'], 'tables/objects.html')


if __name__ == '__main__':
    unittest.main()
