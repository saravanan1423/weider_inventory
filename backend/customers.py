"""Shared customer master, quotation lookup and non-destructive billing import."""
import hashlib
import json
import re

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func, select
from sqlalchemy.dialects.mysql import insert
from sqlalchemy.exc import IntegrityError

from auth import require_login
from database import customers, db, quotation_reviews, quotations

customer_api = Blueprint('customers', __name__)
FIELDS = dict(name=200, address1=1000, address2=1000, city=120, district=120,
              state=80, pin=6, gst=15, contactName=120, phone=10, email=254)


def customer_details(data):
    if not isinstance(data, dict):
        raise ValueError('Enter customer details.')
    details = {}
    for field, maximum in FIELDS.items():
        value = data.get(field, '')
        if not isinstance(value, str) or len(value.strip()) > maximum:
            raise ValueError(f'Enter a valid customer {field}.')
        details[field] = value.strip()
    details['gst'] = details['gst'].upper()
    if not details['name'] or not details['state']:
        raise ValueError('Customer name and state are required.')
    if not re.fullmatch(r'[0-9]{10}', details['phone']):
        raise ValueError('Enter a 10-digit customer contact number.')
    if details['pin'] and not re.fullmatch(r'[0-9]{6}', details['pin']):
        raise ValueError('Enter a 6-digit customer PIN code.')
    if details['email'] and not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', details['email']):
        raise ValueError('Enter a valid customer email address.')
    return details


def lookup_key(details):
    identity = [' '.join(details['name'].casefold().split()), details['phone'], details['gst']]
    return hashlib.sha256(json.dumps(identity, ensure_ascii=False).encode()).hexdigest()


def serialize_customer(row):
    return {**json.loads(row['details']), 'id': row['id'], 'revision': row['revision']}


def save_new_customer(connection, data, owner_id=None, selected_id=None):
    details = customer_details(data)
    if selected_id is not None:
        if type(selected_id) is not int or selected_id < 1:
            raise ValueError('Select a valid customer.')
        if connection.execute(select(customers.c.id).where(customers.c.id == selected_id)).scalar_one_or_none() is None:
            raise ValueError('The selected customer no longer exists. Select the customer again.')
        # A quotation keeps its own address snapshot; it never silently edits a master.
        return selected_id
    key = lookup_key(details)
    connection.execute(insert(customers).values(lookup_key=key, name=details['name'], phone=details['phone'],
                                               gst=details['gst'], details=json.dumps(details), created_by=owner_id, revision=1)
                       .on_duplicate_key_update(lookup_key=key))
    return connection.execute(select(customers.c.id).where(customers.c.lookup_key == key)).scalar_one()


def import_billing_customers(engine):
    """Import usable historical Bill To details without changing saved quotations."""
    skipped = 0
    with engine.begin() as connection:
        before = connection.execute(select(func.count()).select_from(customers)).scalar_one()
        rows = connection.execute(select(quotations.c.id, quotations.c.payload, quotation_reviews.c.owner_id)
                                  .outerjoin(quotation_reviews, quotation_reviews.c.quote_id == quotations.c.id)).mappings().all()
        for row in rows:
            try:
                payload = json.loads(row['payload'])
                selected_id = payload.get('customerId')
                if type(selected_id) is int and connection.execute(select(customers.c.id).where(customers.c.id == selected_id)).scalar_one_or_none() is not None:
                    continue
                customer_id = save_new_customer(connection, payload.get('billTo'), row['owner_id'])
                connection.execute(quotations.update().where(quotations.c.id == row['id']).values(payload=json.dumps({**payload, 'customerId': customer_id})))
            except (ValueError, TypeError):
                skipped += 1
        after = connection.execute(select(func.count()).select_from(customers)).scalar_one()
    return after - before, skipped


@customer_api.get('/api/customers')
@require_login()
def list_customers():
    with db() as connection:
        rows = connection.execute(select(customers).order_by(customers.c.name, customers.c.id)).mappings().all()
    return jsonify([serialize_customer(row) for row in rows])


@customer_api.post('/api/customers')
@require_login()
def create_customer():
    try:
        with db() as connection:
            customer_id = save_new_customer(connection, request.get_json(silent=True), g.user['id'])
            row = connection.execute(select(customers).where(customers.c.id == customer_id)).mappings().one()
        return jsonify(serialize_customer(row)), 200
    except ValueError as error:
        return jsonify(error=str(error)), 400


@customer_api.put('/api/customers/<int:customer_id>')
@require_login(admin=True)
def update_customer(customer_id):
    try:
        data = request.get_json(silent=True)
        details = customer_details(data)
        with db() as connection:
            row = connection.execute(select(customers).where(customers.c.id == customer_id).with_for_update()).mappings().first()
            if row is None:
                return jsonify(error='Customer not found.'), 404
            if data.get('revision') != row['revision']:
                return jsonify(error='This customer has changed. Reopen the latest record before saving.'), 409
            connection.execute(customers.update().where(customers.c.id == customer_id).values(
                name=details['name'], phone=details['phone'], gst=details['gst'], lookup_key=lookup_key(details),
                details=json.dumps(details), revision=row['revision'] + 1))
            row = connection.execute(select(customers).where(customers.c.id == customer_id)).mappings().one()
        return jsonify(serialize_customer(row))
    except ValueError as error:
        return jsonify(error=str(error)), 400
    except IntegrityError:
        return jsonify(error='A customer with that name, phone number and GST number already exists.'), 409
