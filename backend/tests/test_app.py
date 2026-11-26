import copy
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
import unittest
from sqlalchemy import text

from app import app
from config import load_settings
from database import get_engine, users, quotations, quotation_reviews, customers
from werkzeug.security import generate_password_hash
from manage_db import init_database, server_engine


class ApiHostingTests(unittest.TestCase):
    def test_backend_is_api_only(self):
        client = app.test_client()
        response = client.get('/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['service'], 'Weider ERP API')
        self.assertIsNone(app.static_folder)
        self.assertEqual(client.get('/index.html').status_code, 404)
        self.assertEqual(client.get('/weider-logo.png').status_code, 404)


class ProductValidationTests(unittest.TestCase):
    def test_load_cell_and_indicator_validation(self):
        from products import product_details

        load_cell = product_details({
            'productName': 'Load Cell',
            'sNo': 'LC-01',
            'brand': 'Zemic',
            'model': 'HM9B',
            'capacity': '30 Ton',
            'classification': 'Class 4',
            'cableLength': '12 m',
            'warranty': 'yes',
            'coverage': 'replacement',
            'years': '2',
            'remarks': 'Waterproof',
        })
        self.assertEqual(load_cell['classification'], 'Class 4')
        self.assertEqual(load_cell['coverage'], 'replacement')
        self.assertEqual(load_cell['years'], '2')
        self.assertEqual(load_cell['warrantyUnit'], 'years')

        months_cell = product_details({
            'productName': 'Load Cell',
            'sNo': 'LC-02',
            'brand': 'Zemic',
            'model': 'BM14G',
            'warranty': 'yes',
            'coverage': 'service',
            'years': '18',
            'warrantyUnit': 'months',
        })
        self.assertEqual(months_cell['years'], '18')
        self.assertEqual(months_cell['warrantyUnit'], 'months')

        days_indicator = product_details({
            'productName': 'Indicator',
            'sNo': 'IND-02',
            'brand': 'Yaohua',
            'model': 'A12E',
            'warranty': 'yes',
            'coverage': 'service',
            'years': '180',
            'warrantyUnit': 'days',
        })
        self.assertEqual(days_indicator['years'], '180')
        self.assertEqual(days_indicator['warrantyUnit'], 'days')

        indicator = product_details({
            'productName': 'Indicator',
            'sNo': 'IND-01',
            'brand': 'Yaohua',
            'model': 'A12E',
            'capacity': 'ignored',
            'classification': 'Class 1',
            'cableLength': '5 m',
            'warranty': 'no',
            'coverage': 'service',
            'years': '3',
            'remarks': 'LED',
        })
        self.assertEqual(indicator['capacity'], '')
        self.assertEqual(indicator['classification'], '')
        self.assertEqual(indicator['cableLength'], '')
        self.assertEqual(indicator['coverage'], '')
        self.assertEqual(indicator['years'], '')

        junction_box = product_details({
            'productName': 'Junction Box',
            'sNo': 'JB-01',
            'brand': 'Weider',
            'signalType': 'Digital',
            'loadCellCount': '8 Load Cell',
            'warranty': 'yes',
            'coverage': 'replacement',
            'years': '1',
            'remarks': 'SS enclosure',
        })
        self.assertEqual(junction_box['productName'], 'Junction Box')
        self.assertEqual(junction_box['model'], '')
        self.assertEqual(junction_box['signalType'], 'Digital')
        self.assertEqual(junction_box['loadCellCount'], '8 Load Cell')

        jumbo_display = product_details({
            'productName': 'Jumbo Display',
            'sNo': 'JD-01',
            'brand': 'Weider',
            'model': 'JD-100',
            'displaySize': '100 mm',
            'capacity': 'ignored',
            'signalType': 'ignored',
            'warranty': 'yes',
            'coverage': 'service',
            'years': '1',
            'remarks': 'Outdoor bright LED',
        })
        self.assertEqual(jumbo_display['productName'], 'Jumbo Display')
        self.assertEqual(jumbo_display['model'], 'JD-100')
        self.assertEqual(jumbo_display['displaySize'], '100 mm')
        self.assertEqual(jumbo_display['capacity'], '')
        self.assertEqual(jumbo_display['signalType'], '')

        other_product = product_details({
            'productName': 'Other',
            'sNo': 'OTH-01',
            'name': 'Thermal Printer Roll',
            'quantity': '12 box',
            'warranty': 'yes',
            'coverage': 'replacement',
            'years': '6',
            'warrantyUnit': 'months',
            'remarks': 'Packed boxes',
        })
        self.assertEqual(other_product['productName'], 'Other')
        self.assertEqual(other_product['name'], 'Thermal Printer Roll')
        self.assertEqual(other_product['quantity'], '12 box')
        self.assertEqual(other_product['brand'], '')
        self.assertEqual(other_product['warranty'], 'yes')
        self.assertEqual(other_product['coverage'], 'replacement')
        self.assertEqual(other_product['years'], '6')
        self.assertEqual(other_product['warrantyUnit'], 'months')
        self.assertEqual(other_product['remarks'], 'Packed boxes')

        for invalid in [
            {'productName': 'Scale', 'brand': 'X', 'model': 'Y', 'warranty': 'no'},
            {'productName': 'Other', 'sNo': '1', 'name': '', 'quantity': '5 No.s', 'warranty': 'no'},
            {'productName': 'Other', 'sNo': '1', 'name': 'Bolt', 'quantity': 'abc box', 'warranty': 'no'},
            {'productName': 'Other', 'sNo': '1', 'name': 'Bolt', 'quantity': '5 No.s'},
            {'productName': 'Load Cell', 'brand': 'X', 'model': 'Y', 'capacity': 'abc kg', 'warranty': 'no'},
            {'productName': 'Load Cell', 'brand': 'X', 'model': 'Y', 'cableLength': 'long m', 'warranty': 'no'},
            {'productName': 'Load Cell', 'brand': 'X', 'model': 'Y', 'classification': 'Class 7', 'warranty': 'no'},
            {'productName': 'Load Cell', 'brand': 'X', 'model': 'Y', 'warranty': 'yes', 'coverage': 'service', 'years': '0'},
            {'productName': 'Load Cell', 'brand': 'X', 'model': 'Y', 'warranty': 'yes', 'coverage': 'service', 'years': '1', 'warrantyUnit': 'weeks'},
            {'productName': 'Indicator', 'brand': 'X', 'model': 'Y', 'warranty': 'yes', 'coverage': 'other', 'years': '1'},
            {'productName': 'Junction Box', 'brand': 'Weider', 'signalType': 'Optical', 'warranty': 'no'},
            {'productName': 'Junction Box', 'brand': 'Weider', 'loadCellCount': '12 Load Cell', 'warranty': 'no'},
        ]:
            with self.assertRaises(ValueError):
                product_details(invalid)

    def test_product_code_generation_and_serialization(self):
        import json
        from products import product_code_for_id, serialize_product
        self.assertEqual(product_code_for_id(1), '100001')
        self.assertEqual(product_code_for_id(42), '100042')
        serialized = serialize_product({
            'id': 7,
            'revision': 2,
            'details': json.dumps({'productName': 'Indicator', 'sNo': 'IND-7', 'brand': 'Yaohua', 'model': 'A12E', 'warranty': 'no', 'coverage': '', 'years': '', 'remarks': ''}),
        })
        self.assertEqual(serialized['productCode'], '100007')
        self.assertEqual(serialized['id'], 7)
        self.assertEqual(serialized['revision'], 2)


@unittest.skipUnless(os.environ.get('RUN_MYSQL_TESTS') == '1', 'Set RUN_MYSQL_TESTS=1 to run database tests')
class QuotationTests(unittest.TestCase):
    def setUp(self):
        self.previous_config = dict(app.config)
        self.settings = load_settings()
        self.settings.update(
            DB_NAME='weider_erp_test_' + uuid.uuid4().hex[:12],
            DB_USER=os.environ.get('MYSQL_TEST_USER', 'root'),
            DB_PASSWORD=os.environ.get('MYSQL_TEST_PASSWORD', ''),
        )
        init_database(self.settings)
        app.config.update(self.settings, TESTING=True)
        self.client = app.test_client()
        with get_engine(self.settings).begin() as connection:
            connection.execute(users.insert().values(username='testadmin', name='Test Admin', role='admin',
                                                     active=True, password_hash=generate_password_hash('Admin-test-password')))
        self.sign_in(self.client, 'testadmin', 'Admin-test-password')
        self.quote = {
            'date': '2026-11-04', 'billTo': {'name': 'Test customer', 'state': 'Tamil Nadu', 'phone': '9876543210'},
            'shipTo': {'name': 'Test warehouse', 'state': 'Tamil Nadu', 'phone': '9876543210'},
            'items': [{'name': 'Industrial scale', 'hsn': '8423', 'quantity': 2,
                       'unit': "No's", 'price': 1000, 'discount': 10, 'tax': 18,
                       'warranty': 'yes', 'years': 2, 'coverage': 'service'}],
            'freight': 'to_pay', 'freightCharges': 100,
            'deliveryTime': '7 days', 'validity': '30 days'
        }

    def sign_in(self, client, username, password):
        response = client.post('/api/auth/login', json=dict(username=username, password=password))
        self.assertEqual(response.status_code, 200, response.get_json())
        client.environ_base['HTTP_X_CSRF_TOKEN'] = response.get_json()['csrf']
        return response.get_json()

    def create_regular_user(self, username='salesperson'):
        response = self.client.post('/api/users', json=dict(username=username, name='Sales Person',
                                                          role='user', password='User-test-password'))
        self.assertEqual(response.status_code, 201)
        client = app.test_client()
        self.sign_in(client, username, 'User-test-password')
        return client, response.get_json()['id']

    def tearDown(self):
        get_engine(self.settings).dispose()
        engine = server_engine(self.settings)
        try:
            with engine.begin() as connection:
                # Only remove the randomly named schema created by this test.
                connection.execute(text(f"DROP DATABASE `{self.settings['DB_NAME']}`"))
        finally:
            engine.dispose()
            app.config.clear()
            app.config.update(self.previous_config)

    def test_save_read_and_update(self):
        response = self.client.post('/api/quotations', json=self.quote)
        self.assertEqual(response.status_code, 200)
        saved = response.get_json()
        self.assertEqual(saved['number'], '2026110401')
        self.assertEqual(saved['totals']['total'], 2224)
        self.assertEqual(saved['totals']['tax'], 324)
        self.assertEqual(saved['totals']['taxable'], 1800)
        self.assertEqual(saved['items'][0]['total'], 2124)
        self.assertEqual(self.client.get('/api/quotations/1').get_json(), saved)
        saved['items'][0]['quantity'] = 3
        saved['totals']['total'] = 1
        updated = self.client.post('/api/quotations', json=saved).get_json()
        self.assertEqual(updated['number'], saved['number'])
        self.assertEqual(updated['totals']['total'], 3286)
        self.assertEqual(len(self.client.get('/api/quotations').get_json()), 1)

    def test_next_number_shows_serial_without_creating_a_quotation(self):
        for _ in range(2):
            self.assertEqual(self.client.get('/api/quotations/next-number?date=2026-11-04').get_json(), {'number': '2026110401'})
        self.assertEqual(self.client.get('/api/quotations').get_json(), [])
        saved = self.client.post('/api/quotations', json=self.quote).get_json()
        self.assertEqual(saved['number'], '2026110401')
        self.assertEqual(self.client.get('/api/quotations/next-number?date=2026-11-04').get_json(), {'number': '2026110402'})
        saved['number'] = 'QT-99999'
        self.assertEqual(self.client.post('/api/quotations', json=saved).get_json()['number'], '2026110401')
        self.assertEqual(self.client.get('/api/quotations/next-number?date=2026-11-04').get_json(), {'number': '2026110402'})

    def test_validity_date_is_preserved_when_saved_and_reopened(self):
        payload = copy.deepcopy(self.quote)
        payload['validity'] = '2026-11-19'
        saved = self.client.post('/api/quotations', json=payload).get_json()
        self.assertEqual(saved['validity'], '2026-11-19')
        self.assertEqual(self.client.get('/api/quotations').get_json()[0]['validity'], '2026-11-19')
        self.assertEqual(self.client.get(f"/api/quotations/{saved['id']}").get_json()['validity'], '2026-11-19')
        saved['validity'] = '2026-12-01'
        updated = self.client.post('/api/quotations', json=saved).get_json()
        self.assertEqual(updated['validity'], '2026-12-01')
        self.assertEqual(self.client.get('/api/quotations').get_json()[0]['validity'], '2026-12-01')

    def test_rates_and_rounding(self):
        for rate, expected in [(0, 100), (.1, 100), (5, 105), (12, 112), (18, 118)]:
            payload = copy.deepcopy(self.quote)
            payload['items'][0].update(quantity=1, price=100, discount=0, tax=rate)
            payload['freightCharges'] = 0
            self.assertEqual(self.client.post('/api/quotations', json=payload).get_json()['totals']['total'], expected)

    def test_invalid_values(self):
        for key, value in [('quantity', 0), ('price', -1), ('discount', 101), ('tax', 25), ('price', 'NaN'), ('years', 0)]:
            payload = copy.deepcopy(self.quote)
            payload['items'][0][key] = value
            self.assertEqual(self.client.post('/api/quotations', json=payload).status_code, 400)
        self.assertEqual(self.client.post('/api/quotations', json={}).status_code, 400)
        self.assertEqual(self.client.get('/api/quotations/999').status_code, 404)

    def test_contact_numbers_require_ten_ascii_digits(self):
        for address in ['billTo', 'shipTo']:
            for phone in ['123456789', '12345678901', '98765abcde', '+919876543210', '98765 4321', '９８７６５４３２１０']:
                payload = copy.deepcopy(self.quote)
                payload[address]['phone'] = phone
                response = self.client.post('/api/quotations', json=payload)
                self.assertEqual(response.status_code, 400)
            for phone in ['9876543210', '0123456789']:
                payload = copy.deepcopy(self.quote)
                payload[address]['phone'] = phone
                response = self.client.post('/api/quotations', json=payload)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.get_json()[address]['phone'], phone)

    def test_billing_and_shipping_require_state_and_contact_number(self):
        for address in ['billTo', 'shipTo']:
            for field in ['state', 'phone']:
                for value in ['', '   ', None]:
                    payload = copy.deepcopy(self.quote)
                    payload[address][field] = value
                    self.assertEqual(self.client.post('/api/quotations', json=payload).status_code, 400)
                payload = copy.deepcopy(self.quote)
                del payload[address][field]
                self.assertEqual(self.client.post('/api/quotations', json=payload).status_code, 400)
        payload = copy.deepcopy(self.quote)
        payload['shipTo'] = copy.deepcopy(payload['billTo'])
        self.assertEqual(self.client.post('/api/quotations', json=payload).status_code, 200)

    def test_tamil_nadu_tax_split_and_interstate_override(self):
        for state in ['Tamil Nadu', 'TN', ' tamil nadu ']:
            payload = copy.deepcopy(self.quote)
            payload['billTo']['state'] = state
            payload['items'][0]['tax'] = 12
            saved = self.client.post('/api/quotations', json=payload).get_json()
            self.assertEqual(saved['totals']['cgst'], 108)
            self.assertEqual(saved['totals']['sgst'], 108)
            self.assertEqual(saved['totals']['igst'], 0)
            self.assertEqual(saved['totals']['taxBreakdown'], [
                {'label': 'CGST @ 6%', 'amount': 108}, {'label': 'SGST @ 6%', 'amount': 108}])
        payload['billTo']['state'] = 'Karnataka'
        saved = self.client.post('/api/quotations', json=payload).get_json()
        self.assertEqual(saved['items'][0]['tax'], 12)
        self.assertEqual(saved['items'][0]['appliedTax'], 18)
        self.assertEqual(saved['items'][0]['total'], 2124)
        self.assertEqual(saved['totals']['cgst'], 0)
        self.assertEqual(saved['totals']['sgst'], 0)
        self.assertEqual(saved['totals']['igst'], 324)
        self.assertEqual(saved['totals']['taxBreakdown'], [{'label': 'IGST @ 18%', 'amount': 324}])

    def test_component_rounding_matches_line_totals(self):
        payload = copy.deepcopy(self.quote)
        payload['billTo']['state'] = 'Tamil Nadu'
        payload['items'][0].update(quantity=1, price=10, discount=0, tax=.1)
        payload['freightCharges'] = 0
        saved = self.client.post('/api/quotations', json=payload).get_json()
        self.assertEqual(saved['totals']['cgst'], .01)
        self.assertEqual(saved['totals']['sgst'], .01)
        self.assertEqual(saved['totals']['unroundedTotal'], 10.02)
        self.assertEqual(saved['totals']['roundOff'], -.02)
        self.assertEqual(saved['totals']['total'], 10)
        self.assertEqual(saved['items'][0]['total'], 10.02)

    def test_round_off_is_saved_with_positive_negative_and_half_rupee_values(self):
        for price, total, adjustment in [(.95, 1, .05), (1.24, 1, -.24), (1.5, 2, .5), (2, 2, 0), (0, 0, 0)]:
            payload = copy.deepcopy(self.quote)
            payload['items'][0].update(quantity=1, price=price, discount=0, tax=0)
            payload['freightCharges'] = 0
            saved = self.client.post('/api/quotations', json=payload).get_json()
            self.assertEqual(saved['totals']['unroundedTotal'], price)
            self.assertEqual(saved['totals']['roundOff'], adjustment)
            self.assertEqual(saved['totals']['total'], total)
            reopened = self.client.get(f"/api/quotations/{saved['id']}").get_json()
            self.assertEqual(reopened['totals'], saved['totals'])
            row = next(row for row in self.client.get('/api/quotations').get_json() if row['id'] == saved['id'])
            self.assertEqual(row['total'], total)


    def test_concurrent_saves_receive_unique_quotation_numbers(self):
        def save_one(index):
            payload = copy.deepcopy(self.quote)
            payload['billTo']['name'] = f'Concurrent customer {index}'
            with app.test_client() as client:
                client.set_cookie('weider_session', self.client.get_cookie('weider_session', path='/api').value, path='/api')
                client.environ_base['HTTP_X_CSRF_TOKEN'] = self.client.environ_base['HTTP_X_CSRF_TOKEN']
                response = client.post('/api/quotations', json=payload)
                return response.status_code, response.get_json()
        with ThreadPoolExecutor(max_workers=4) as executor:
            results = list(executor.map(save_one, range(8)))
        self.assertTrue(all(status == 200 for status, _ in results))
        self.assertEqual(len({payload['number'] for _, payload in results}), 8)
        self.assertEqual(len({payload['id'] for _, payload in results}), 8)
        self.assertEqual({payload['number'] for _, payload in results}, {f'20261104{i:02d}' for i in range(1, 9)})
        self.assertEqual(len(self.client.get('/api/quotations').get_json()), 8)

    def test_login_logout_and_api_protection(self):
        anonymous = app.test_client()
        for path in ['/api/quotations', '/api/quotations/next-number', '/api/users', '/api/approval-requests']:
            self.assertEqual(anonymous.get(path).status_code, 401)
        self.assertEqual(anonymous.post('/api/quotations', json=self.quote).status_code, 401)
        self.assertEqual(anonymous.post('/api/auth/login', json=dict(username='testadmin', password='wrong')).status_code, 401)
        self.assertEqual(self.client.get('/api/auth/me').get_json()['user']['role'], 'admin')
        self.assertNotIn('password_hash', self.client.get('/api/auth/me').get_json()['user'])
        self.assertEqual(self.client.post('/api/auth/logout').status_code, 200)
        self.assertEqual(self.client.get('/api/quotations').status_code, 401)

    def test_user_submission_admin_edit_approval_and_resubmission(self):
        user, user_id = self.create_regular_user()
        forged = copy.deepcopy(self.quote)
        forged.update(status='approved', ownerId=999, approvedBy=user_id)
        saved = user.post('/api/quotations', json=forged).get_json()
        self.assertEqual(saved['status'], 'pending')
        self.assertEqual(saved['ownerId'], user_id)
        self.assertEqual(user.get(f"/api/quotations/{saved['id']}/preview").status_code, 403)
        self.assertEqual(user.post(f"/api/quotations/{saved['id']}/approve", json={'revision': 1}).status_code, 403)
        requests = self.client.get('/api/approval-requests').get_json()
        self.assertEqual(requests[0]['requestedBy'], 'Sales Person')
        self.assertEqual(requests[0]['products'][0]['name'], 'Industrial scale')
        self.assertEqual(requests[0]['products'][0]['price'], 1000)
        saved['items'][0]['price'] = 2000
        edited = self.client.post('/api/quotations', json=saved).get_json()
        self.assertEqual(edited['ownerId'], user_id)
        self.assertEqual(edited['revision'], 2)
        self.assertEqual(self.client.post(f"/api/quotations/{saved['id']}/approve", json={'revision': 1}).status_code, 409)
        approved = self.client.post(f"/api/quotations/{saved['id']}/approve", json={'revision': 2}).get_json()
        self.assertEqual(approved['status'], 'approved')
        self.assertEqual(self.client.get('/api/approval-requests').get_json(), [])
        preview = user.get(f"/api/quotations/{saved['id']}/preview")
        self.assertEqual(preview.status_code, 200)
        self.assertEqual(preview.get_json()['items'][0]['price'], 2000)
        approved['items'][0]['price'] = 2100
        submitted = user.post('/api/quotations', json=approved).get_json()
        self.assertEqual(submitted['status'], 'pending')
        self.assertIsNone(submitted['approvedBy'])
        self.assertEqual(user.get(f"/api/quotations/{saved['id']}/preview").status_code, 403)

    def test_users_cannot_access_other_users_quotes_or_manage_accounts(self):
        first, _ = self.create_regular_user()
        second, _ = self.create_regular_user('anotheruser')
        saved = first.post('/api/quotations', json=self.quote).get_json()
        self.assertEqual(second.get('/api/quotations').get_json(), [])
        self.assertEqual(second.get(f"/api/quotations/{saved['id']}").status_code, 404)
        self.assertEqual(second.get(f"/api/quotations/{saved['id']}/preview").status_code, 404)
        self.assertEqual(second.post('/api/quotations', json=saved).status_code, 404)
        self.assertEqual(second.get('/api/approval-requests').status_code, 403)
        self.assertEqual(second.get('/api/users').status_code, 403)
        self.assertEqual(second.post('/api/users', json={}).status_code, 403)

    def test_csrf_and_last_admin_protection(self):
        csrf = self.client.environ_base.pop('HTTP_X_CSRF_TOKEN')
        self.assertEqual(self.client.post('/api/quotations', json=self.quote).status_code, 403)
        self.client.environ_base['HTTP_X_CSRF_TOKEN'] = csrf
        admin = self.client.get('/api/auth/me').get_json()['user']
        response = self.client.put(f"/api/users/{admin['id']}", json={**admin, 'role': 'user'})
        self.assertEqual(response.status_code, 400)
        response = self.client.put(f"/api/users/{admin['id']}", json={**admin, 'active': False})
        self.assertEqual(response.status_code, 400)

    def test_account_disable_and_password_change_revoke_sessions(self):
        user, user_id = self.create_regular_user()
        details = dict(username='salesperson', name='Sales Person', role='user', active=False)
        self.assertEqual(self.client.put(f'/api/users/{user_id}', json=details).status_code, 200)
        self.assertEqual(user.get('/api/quotations').status_code, 401)
        self.assertEqual(user.post('/api/auth/login', json=dict(username='salesperson', password='User-test-password')).status_code, 401)
        details.update(active=True, password='New-user-password')
        self.assertEqual(self.client.put(f'/api/users/{user_id}', json=details).status_code, 200)
        self.assertEqual(user.post('/api/auth/login', json=dict(username='salesperson', password='User-test-password')).status_code, 401)
        self.sign_in(user, 'salesperson', 'New-user-password')

    def test_stale_edit_is_rejected_and_old_quotations_are_admin_only(self):
        saved = self.client.post('/api/quotations', json=self.quote).get_json()
        self.assertEqual(self.client.post('/api/quotations', json=saved).status_code, 200)
        self.assertEqual(self.client.post('/api/quotations', json=saved).status_code, 409)
        with get_engine(self.settings).begin() as connection:
            connection.execute(quotation_reviews.delete().where(quotation_reviews.c.quote_id == saved['id']))
        user, _ = self.create_regular_user()
        self.assertEqual(user.get('/api/quotations').get_json(), [])
        legacy = self.client.get(f"/api/quotations/{saved['id']}").get_json()
        self.assertEqual(legacy['status'], 'pending')
        self.assertEqual(legacy['revision'], 0)
        approved = self.client.post(f"/api/quotations/{saved['id']}/approve", json={'revision': 0})
        self.assertEqual(approved.status_code, 200)

    def test_sign_in_throttling_and_secure_cookie(self):
        anonymous = app.test_client()
        for _ in range(10):
            self.assertEqual(anonymous.post('/api/auth/login', json=dict(username='missing', password='wrong')).status_code, 401)
        self.assertEqual(anonymous.post('/api/auth/login', json=dict(username='missing', password='wrong')).status_code, 429)
        app.config['AUTH_COOKIE_SECURE'] = True
        response = anonymous.post('/api/auth/login', json=dict(username='testadmin', password='Admin-test-password'))
        self.assertIn('Secure', response.headers['Set-Cookie'])
        self.assertIn('HttpOnly', response.headers['Set-Cookie'])
        self.assertIn('SameSite=Lax', response.headers['Set-Cookie'])

    def test_role_changes_are_applied_on_new_sessions_and_old_sessions_are_revoked(self):
        user, user_id = self.create_regular_user()
        details = dict(username='salesperson', name='Sales Person', role='admin', active=True)
        self.assertEqual(self.client.put(f'/api/users/{user_id}', json=details).status_code, 200)
        self.assertEqual(user.get('/api/users').status_code, 401)
        session = self.sign_in(user, 'salesperson', 'User-test-password')
        self.assertEqual(session['user']['role'], 'admin')
        self.assertEqual(user.get('/api/users').status_code, 200)
        details['role'] = 'user'
        self.assertEqual(self.client.put(f'/api/users/{user_id}', json=details).status_code, 200)
        self.assertEqual(user.get('/api/users').status_code, 401)
        self.sign_in(user, 'salesperson', 'User-test-password')
        self.assertEqual(user.get('/api/users').status_code, 403)

    def test_expired_sessions_do_not_authenticate(self):
        from datetime import timedelta
        from auth import utcnow
        from database import auth_sessions
        with get_engine(self.settings).begin() as connection:
            connection.execute(auth_sessions.update().values(expires_at=utcnow() - timedelta(seconds=1)))
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)

    def test_rejection_is_admin_only_and_users_can_edit_and_resubmit(self):
        user, _ = self.create_regular_user()
        saved = user.post('/api/quotations', json=self.quote).get_json()
        endpoint = f"/api/quotations/{saved['id']}/reject"
        self.assertEqual(user.post(endpoint, json={'revision': saved['revision']}).status_code, 403)
        self.assertEqual(self.client.post(endpoint, json={'revision': 0}).status_code, 409)
        rejected = self.client.post(endpoint, json={'revision': saved['revision']}).get_json()
        self.assertEqual(rejected['status'], 'rejected')
        self.assertEqual(user.get(f"/api/quotations/{saved['id']}/preview").status_code, 403)
        self.assertEqual(self.client.get('/api/approval-requests').get_json(), [])
        listed = user.get('/api/quotations').get_json()[0]
        self.assertEqual(listed['status'], 'rejected')
        self.assertEqual(listed['products'][0]['name'], 'Industrial scale')
        self.assertEqual(listed['requestedBy'], 'Sales Person')
        self.assertEqual(self.client.post(f"/api/quotations/{saved['id']}/approve", json={'revision': rejected['revision']}).status_code, 409)
        rejected['items'][0]['price'] = 1500
        resubmitted = user.post('/api/quotations', json=rejected).get_json()
        self.assertEqual(resubmitted['status'], 'pending')
        self.assertEqual(resubmitted['revision'], 2)
        self.assertEqual(self.client.post(f"/api/quotations/{saved['id']}/approve", json={'revision': 2}).get_json()['status'], 'approved')

    def test_daily_numbering_restarts_and_saved_numbers_remain_unchanged(self):
        first = self.client.post('/api/quotations', json=self.quote).get_json()
        self.assertEqual(first['number'], '2026110401')
        second_day = copy.deepcopy(self.quote)
        second_day['date'] = '2026-11-05'
        second = self.client.post('/api/quotations', json=second_day).get_json()
        self.assertEqual(second['number'], '2026110501')
        first['date'] = '2026-11-05'
        edited = self.client.post('/api/quotations', json=first).get_json()
        self.assertEqual(edited['number'], '2026110401')
        self.assertEqual(self.client.post('/api/quotations', json=self.quote).get_json()['number'], '2026110402')
        for invalid in ['bad', '2026-02-30', '20261104', '']:
            self.assertEqual(self.client.get('/api/quotations/next-number', query_string={'date': invalid}).status_code, 400)

    def test_customer_master_is_saved_automatically_and_deduplicated(self):
        user, _ = self.create_regular_user()
        self.assertEqual(app.test_client().get('/api/customers').status_code, 401)
        payload = copy.deepcopy(self.quote)
        payload['billTo'].update(address1='12 Industrial Road', address2='Peelamedu', city='Coimbatore', district='Coimbatore',
                                 pin='641004', gst='33ABCDE1234F1Z5', contactName='Ramesh', email='sales@example.com')
        saved = user.post('/api/quotations', json=payload).get_json()
        records = user.get('/api/customers').get_json()
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]['id'], saved['customerId'])
        for field, value in payload['billTo'].items():
            self.assertEqual(records[0][field], value)
        repeated = copy.deepcopy(payload)
        repeated['billTo']['name'] = '  TEST   CUSTOMER  '
        again = user.post('/api/quotations', json=repeated).get_json()
        self.assertEqual(again['customerId'], saved['customerId'])
        self.assertEqual(len(user.get('/api/customers').get_json()), 1)

    def test_selecting_customer_keeps_a_quotation_snapshot_without_overwriting_master(self):
        original = self.client.post('/api/customers', json={**self.quote['billTo'], 'address1': 'Original address'}).get_json()
        payload = copy.deepcopy(self.quote)
        payload['customerId'] = original['id']
        payload['billTo']['address1'] = 'Quotation-specific address'
        saved = self.client.post('/api/quotations', json=payload).get_json()
        self.assertEqual(saved['customerId'], original['id'])
        self.assertEqual(saved['billTo']['address1'], 'Quotation-specific address')
        self.assertEqual(self.client.get('/api/customers').get_json()[0]['address1'], 'Original address')
        payload['customerId'] = 99999
        self.assertEqual(self.client.post('/api/quotations', json=payload).status_code, 400)
        self.assertEqual(len(self.client.get('/api/quotations').get_json()), 1)

    def test_customer_updates_require_admin_and_current_revision(self):
        user, _ = self.create_regular_user()
        record = user.post('/api/customers', json=self.quote['billTo']).get_json()
        endpoint = f"/api/customers/{record['id']}"
        changed = {**record, 'address1': 'Updated address'}
        self.assertEqual(user.put(endpoint, json=changed).status_code, 403)
        response = self.client.put(endpoint, json=changed)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['address1'], 'Updated address')
        self.assertEqual(self.client.put(endpoint, json=changed).status_code, 409)
        for phone in ['123', 'letters']:
            self.assertEqual(user.post('/api/customers', json={**record, 'phone': phone}).status_code, 400)

    def test_billing_backfill_preserves_quotes_and_does_not_duplicate_edited_customers(self):
        from customers import import_billing_customers
        import json
        saved = self.client.post('/api/quotations', json=self.quote).get_json()
        legacy = {key: value for key, value in saved.items() if key not in ['customerId', 'status', 'revision', 'ownerId', 'approvedAt', 'approvedBy']}
        engine = get_engine(self.settings)
        with engine.begin() as connection:
            connection.execute(customers.delete())
            connection.execute(quotations.update().where(quotations.c.id == saved['id']).values(payload=json.dumps(legacy)))
        self.assertEqual(import_billing_customers(engine), (1, 0))
        record = self.client.get('/api/customers').get_json()[0]
        self.client.put(f"/api/customers/{record['id']}", json={**record, 'name': 'Renamed company'})
        self.assertEqual(import_billing_customers(engine), (0, 0))
        reopened = self.client.get(f"/api/quotations/{saved['id']}").get_json()
        self.assertEqual(reopened['number'], saved['number'])
        self.assertEqual(reopened['billTo'], saved['billTo'])
        self.assertEqual(reopened['totals'], saved['totals'])
        self.assertEqual(reopened['customerId'], record['id'])

    def test_product_master_crud_and_permissions(self):
        user, _ = self.create_regular_user()
        self.assertEqual(app.test_client().get('/api/products').status_code, 401)
        created = user.post('/api/products', json={
            'productName': 'Load Cell', 'sNo': 'LC-10', 'brand': 'Zemic', 'model': 'HM9B',
            'capacity': '30 Ton', 'classification': 'Class 5', 'cableLength': '10 m',
            'warranty': 'yes', 'coverage': 'service', 'years': '2', 'remarks': 'Tested',
        })
        self.assertEqual(created.status_code, 200)
        record = created.get_json()
        self.assertEqual(record['classification'], 'Class 5')
        self.assertEqual(record['productCode'], f"{100000 + record['id']}")
        self.assertEqual(len(user.get('/api/products').get_json()), 1)
        looked_up = user.get('/api/products/lookup', query_string={'code': record['productCode']})
        self.assertEqual(looked_up.status_code, 200)
        self.assertEqual(looked_up.get_json()['id'], record['id'])
        self.assertEqual(user.get('/api/products/lookup', query_string={'code': '999999'}).status_code, 404)
        self.assertEqual(user.get('/api/products/lookup').status_code, 400)
        changed = {**record, 'capacity': '40 Ton'}
        self.assertEqual(user.put(f"/api/products/{record['id']}", json=changed).status_code, 403)
        updated = self.client.put(f"/api/products/{record['id']}", json=changed)
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.get_json()['capacity'], '40 Ton')
        self.assertEqual(updated.get_json()['productCode'], record['productCode'])
        self.assertEqual(self.client.put(f"/api/products/{record['id']}", json=changed).status_code, 409)

    def test_brand_and_model_masters_crud_permissions_and_duplicates(self):
        user, _ = self.create_regular_user()
        self.assertEqual(app.test_client().get('/api/brands').status_code, 401)
        self.assertEqual(app.test_client().get('/api/models').status_code, 401)

        brand = user.post('/api/brands', json={'name': 'Zemic'}).get_json()
        self.assertEqual(brand['name'], 'Zemic')
        self.assertEqual(user.post('/api/brands', json={'name': '  zemic  '}).status_code, 409)

        model = user.post('/api/models', json={'name': 'HM9B', 'brandName': 'Zemic'}).get_json()
        self.assertEqual(model['name'], 'HM9B')
        self.assertEqual(model['brandName'], 'Zemic')
        self.assertEqual(user.post('/api/models', json={'name': 'hm9b', 'brandName': 'Zemic'}).status_code, 409)

        self.assertEqual(user.put(f"/api/brands/{brand['id']}", json={**brand, 'name': 'Zemic Corp'}).status_code, 403)
        renamed = self.client.put(f"/api/brands/{brand['id']}", json={**brand, 'name': 'Zemic Corp'})
        self.assertEqual(renamed.status_code, 200)
        self.assertEqual(renamed.get_json()['name'], 'Zemic Corp')
        self.assertEqual(self.client.get('/api/models').get_json()[0]['brandName'], 'Zemic Corp')
        self.assertEqual(self.client.put(f"/api/brands/{brand['id']}", json={**brand, 'name': 'Other'}).status_code, 409)

        latest_model = self.client.get('/api/models').get_json()[0]
        self.assertEqual(user.put(f"/api/models/{latest_model['id']}", json={**latest_model, 'name': 'HM9B-2'}).status_code, 403)
        updated_model = self.client.put(f"/api/models/{latest_model['id']}", json={**latest_model, 'name': 'HM9B-2'})
        self.assertEqual(updated_model.status_code, 200)
        self.assertEqual(updated_model.get_json()['name'], 'HM9B-2')


if __name__ == '__main__':
    unittest.main()
