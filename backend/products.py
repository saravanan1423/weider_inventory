"""Shared product, brand, and model masters."""
from decimal import Decimal, InvalidOperation
import hashlib
import json
import re

from flask import Blueprint, g, jsonify, request
from sqlalchemy import select
from sqlalchemy.dialects.mysql import insert
from sqlalchemy.exc import IntegrityError

from auth import require_login
from database import brands, db, models, products

product_api = Blueprint('products', __name__)

PRODUCT_CODE_OFFSET = 100000
PRODUCT_NAMES = ('Load Cell', 'Indicator', 'Junction Box', 'Jumbo Display', 'Other')
CLASSIFICATIONS = tuple(f'Class {index}' for index in range(1, 7))
JUNCTION_SIGNAL_TYPES = ('Digital', 'Analog')
JUNCTION_LOAD_CELLS = ('4 Load Cell', '6 Load Cell', '8 Load Cell', '10 Load Cell')
OTHER_QUANTITY_UNITS = ('No.s', 'kg', 'm', 'l', 'box')
WARRANTY_OPTIONS = ('yes', 'no')
WARRANTY_UNITS = ('years', 'months', 'days')
WARRANTY_LIMITS = {
    'years': Decimal('100'),
    'months': Decimal('1200'),
    'days': Decimal('36500'),
}
COVERAGE_OPTIONS = ('service', 'replacement')

TEXT_LIMITS = {
    'sNo': 64,
    'name': 120,
    'brand': 120,
    'model': 120,
    'capacity': 120,
    'cableLength': 120,
    'displaySize': 120,
    'quantity': 120,
    'remarks': 1000,
}


def _clean_text(data, field):
    value = data.get(field, '')
    if not isinstance(value, str) or len(value.strip()) > TEXT_LIMITS[field]:
        raise ValueError(f'Enter a valid product {field}.')
    return value.strip()


def _clean_duration(value, unit):
    text = str(value if value is not None else '').strip()
    if not text:
        raise ValueError(f'Enter warranty {unit}.')
    try:
        parsed = Decimal(text)
    except (InvalidOperation, ValueError):
        raise ValueError(f'Enter valid warranty {unit}.') from None
    maximum = WARRANTY_LIMITS[unit]
    if not parsed.is_finite() or parsed <= 0 or parsed > maximum:
        raise ValueError(f'Warranty {unit} must be greater than zero and at most {maximum}.')
    normalized = int(parsed) if parsed == parsed.to_integral_value() else float(parsed)
    return str(normalized)


def _clean_numeric_with_unit(data, field, label, units):
    text = _clean_text(data, field)
    if not text:
        return ''
    ordered = '|'.join(re.escape(item) for item in sorted(units, key=len, reverse=True))
    match = re.fullmatch(rf'(.+?)\s*({ordered})', text, re.IGNORECASE)
    if match:
        number_text = match.group(1).strip()
        unit = next(item for item in units if item.lower() == match.group(2).lower())
    else:
        number_text = text
        unit = ''
    try:
        parsed = Decimal(number_text)
    except (InvalidOperation, ValueError):
        raise ValueError(f'Enter a numeric {label}.') from None
    if not parsed.is_finite() or parsed <= 0:
        raise ValueError(f'Enter a numeric {label} greater than zero.')
    normalized = int(parsed) if parsed == parsed.to_integral_value() else float(parsed)
    return f'{normalized} {unit}'.strip()


def product_details(data):
    """Validate and normalize a Product Master payload."""
    if not isinstance(data, dict):
        raise ValueError('Enter product details.')
    product_name = str(data.get('productName', '')).strip()
    if product_name not in PRODUCT_NAMES:
        raise ValueError('Select a valid product name (Load Cell, Indicator, Junction Box, Jumbo Display, or Other).')

    s_no = _clean_text(data, 'sNo')
    if product_name == 'Other':
        item_name = _clean_text(data, 'name')
        if not item_name:
            raise ValueError('Enter a product name.')
        quantity = _clean_numeric_with_unit(data, 'quantity', 'quantity', OTHER_QUANTITY_UNITS)
        brand = ''
        model = ''
    else:
        item_name = ''
        quantity = ''
        brand = _clean_text(data, 'brand')
        if not brand:
            raise ValueError('Enter a product brand.')
        if product_name == 'Junction Box':
            model = ''
        else:
            model = _clean_text(data, 'model')
            if not model:
                raise ValueError('Enter a product model.')

    warranty = str(data.get('warranty', '')).strip().lower()
    if warranty not in WARRANTY_OPTIONS:
        raise ValueError('Select a warranty option (Yes or No).')

    if warranty == 'yes':
        coverage = str(data.get('coverage', '')).strip().lower()
        if coverage not in COVERAGE_OPTIONS:
            raise ValueError('Select warranty coverage (Service or Replacement).')
        warranty_unit = str(data.get('warrantyUnit') or 'years').strip().lower()
        if warranty_unit not in WARRANTY_UNITS:
            raise ValueError('Select a warranty duration unit (Years, Months, or Days).')
        years = _clean_duration(data.get('years'), warranty_unit)
    else:
        coverage = ''
        warranty_unit = ''
        years = ''

    if product_name == 'Load Cell':
        capacity = _clean_numeric_with_unit(data, 'capacity', 'capacity', ('kg', 'Ton'))
        classification = str(data.get('classification', '')).strip()
        if classification and classification not in CLASSIFICATIONS:
            raise ValueError('Select a valid classification (Class 1 to Class 6).')
        cable_length = _clean_numeric_with_unit(data, 'cableLength', 'cable length', ('m', 'cm', 'inch', 'mm'))
    else:
        capacity = ''
        classification = ''
        cable_length = ''

    if product_name == 'Junction Box':
        signal_type = str(data.get('signalType', '')).strip()
        if signal_type and signal_type not in JUNCTION_SIGNAL_TYPES:
            raise ValueError('Select Digital or Analog for Junction Box.')
        load_cell_count = str(data.get('loadCellCount', '')).strip()
        if load_cell_count and load_cell_count not in JUNCTION_LOAD_CELLS:
            raise ValueError('Select 4 Load Cell, 6 Load Cell, 8 Load Cell, or 10 Load Cell.')
    else:
        signal_type = ''
        load_cell_count = ''

    display_size = _clean_text(data, 'displaySize') if product_name == 'Jumbo Display' else ''

    remarks = _clean_text(data, 'remarks')

    return {
        'productName': product_name,
        'sNo': s_no,
        'name': item_name,
        'quantity': quantity,
        'brand': brand,
        'model': model,
        'capacity': capacity,
        'classification': classification,
        'cableLength': cable_length,
        'signalType': signal_type,
        'loadCellCount': load_cell_count,
        'displaySize': display_size,
        'warranty': warranty,
        'coverage': coverage,
        'years': years,
        'warrantyUnit': warranty_unit,
        'remarks': remarks,
    }


def product_code_for_id(product_id):
    """Return the unique numeric barcode/QR code for a saved product."""
    return str(PRODUCT_CODE_OFFSET + int(product_id))


def serialize_product(row):
    details = json.loads(row['details'])
    details.setdefault('productCode', product_code_for_id(row['id']))
    return {**details, 'id': row['id'], 'revision': row['revision']}


@product_api.get('/api/products')
@require_login()
def list_products():
    with db() as connection:
        rows = connection.execute(
            select(products).order_by(products.c.product_name, products.c.brand, products.c.model, products.c.id)
        ).mappings().all()
    return jsonify([serialize_product(row) for row in rows])


@product_api.get('/api/products/lookup')
@require_login()
def lookup_product():
    """Find a saved product by its generated unique barcode/QR number."""
    code = (request.args.get('code') or '').strip()
    if not code:
        return jsonify(error='Enter a unique number or scan a QR code.'), 400
    with db() as connection:
        if code.isdigit() and int(code) > PRODUCT_CODE_OFFSET:
            candidate_id = int(code) - PRODUCT_CODE_OFFSET
            direct = connection.execute(
                select(products).where(products.c.id == candidate_id)
            ).mappings().first()
            if direct is not None:
                serialized = serialize_product(direct)
                if str(serialized.get('productCode', '')).strip().casefold() == code.casefold():
                    return jsonify(serialized)
        rows = connection.execute(select(products)).mappings().all()
    for row in rows:
        serialized = serialize_product(row)
        if str(serialized.get('productCode', '')).strip().casefold() == code.casefold():
            return jsonify(serialized)
    return jsonify(error=f'No product found for code {code}.'), 404


@product_api.post('/api/products')
@require_login()
def create_product():
    try:
        details = product_details(request.get_json(silent=True))
        with db() as connection:
            cursor = connection.execute(
                products.insert().values(
                    product_name=details['productName'],
                    s_no=details['sNo'],
                    brand=details['brand'],
                    model=details['model'],
                    details=json.dumps(details),
                    created_by=g.user['id'],
                    revision=1,
                )
            )
            product_id = cursor.inserted_primary_key[0]
            details['productCode'] = product_code_for_id(product_id)
            connection.execute(
                products.update()
                .where(products.c.id == product_id)
                .values(details=json.dumps(details))
            )
            row = connection.execute(select(products).where(products.c.id == product_id)).mappings().one()
        return jsonify(serialize_product(row)), 200
    except ValueError as error:
        return jsonify(error=str(error)), 400


@product_api.put('/api/products/<int:product_id>')
@require_login(admin=True)
def update_product(product_id):
    try:
        data = request.get_json(silent=True)
        details = product_details(data)
        with db() as connection:
            row = connection.execute(
                select(products).where(products.c.id == product_id).with_for_update()
            ).mappings().first()
            if row is None:
                return jsonify(error='Product not found.'), 404
            if data.get('revision') != row['revision']:
                return jsonify(error='This product has changed. Reopen the latest record before saving.'), 409
            existing_details = json.loads(row['details'])
            details['productCode'] = existing_details.get('productCode') or product_code_for_id(product_id)
            connection.execute(
                products.update()
                .where(products.c.id == product_id)
                .values(
                    product_name=details['productName'],
                    s_no=details['sNo'],
                    brand=details['brand'],
                    model=details['model'],
                    details=json.dumps(details),
                    revision=row['revision'] + 1,
                )
            )
            row = connection.execute(select(products).where(products.c.id == product_id)).mappings().one()
        return jsonify(serialize_product(row))
    except ValueError as error:
        return jsonify(error=str(error)), 400


def _master_key(*parts):
    normalized = [' '.join(part.casefold().split()) for part in parts]
    return hashlib.sha256(json.dumps(normalized, ensure_ascii=False).encode()).hexdigest()


def brand_details(data):
    if not isinstance(data, dict):
        raise ValueError('Enter brand details.')
    name = data.get('name', '')
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 120:
        raise ValueError('Enter a valid brand name.')
    return {'name': name.strip()}


def model_details(data):
    if not isinstance(data, dict):
        raise ValueError('Enter model details.')
    name = data.get('name', '')
    if not isinstance(name, str) or not name.strip() or len(name.strip()) > 120:
        raise ValueError('Enter a valid model name.')
    brand_name = data.get('brandName', '')
    if not isinstance(brand_name, str) or len(brand_name.strip()) > 120:
        raise ValueError('Enter a valid brand name.')
    return {'name': name.strip(), 'brandName': brand_name.strip()}


def serialize_brand(row):
    return {'id': row['id'], 'name': row['name'], 'revision': row['revision']}


def serialize_model(row):
    return {'id': row['id'], 'name': row['name'], 'brandName': row['brand_name'], 'revision': row['revision']}


def import_product_brands_and_models(engine):
    """Backfill brands and models from saved products without duplicating existing entries."""
    with engine.begin() as connection:
        rows = connection.execute(select(products.c.brand, products.c.model, products.c.created_by)).mappings().all()
        for row in rows:
            brand_name = (row['brand'] or '').strip()
            model_name = (row['model'] or '').strip()
            if brand_name:
                key = _master_key(brand_name)
                connection.execute(
                    insert(brands)
                    .values(lookup_key=key, name=brand_name, created_by=row['created_by'], revision=1)
                    .on_duplicate_key_update(lookup_key=key)
                )
            if model_name:
                key = _master_key(brand_name, model_name)
                connection.execute(
                    insert(models)
                    .values(lookup_key=key, brand_name=brand_name, name=model_name, created_by=row['created_by'], revision=1)
                    .on_duplicate_key_update(lookup_key=key)
                )


@product_api.get('/api/brands')
@require_login()
def list_brands():
    with db() as connection:
        rows = connection.execute(select(brands).order_by(brands.c.name, brands.c.id)).mappings().all()
    return jsonify([serialize_brand(row) for row in rows])


@product_api.post('/api/brands')
@require_login()
def create_brand():
    try:
        details = brand_details(request.get_json(silent=True))
        key = _master_key(details['name'])
        with db() as connection:
            cursor = connection.execute(
                brands.insert().values(
                    lookup_key=key,
                    name=details['name'],
                    created_by=g.user['id'],
                    revision=1,
                )
            )
            row = connection.execute(select(brands).where(brands.c.id == cursor.inserted_primary_key[0])).mappings().one()
        return jsonify(serialize_brand(row)), 200
    except ValueError as error:
        return jsonify(error=str(error)), 400
    except IntegrityError:
        return jsonify(error='This brand already exists.'), 409


@product_api.put('/api/brands/<int:brand_id>')
@require_login(admin=True)
def update_brand(brand_id):
    try:
        data = request.get_json(silent=True)
        details = brand_details(data)
        key = _master_key(details['name'])
        with db() as connection:
            row = connection.execute(select(brands).where(brands.c.id == brand_id).with_for_update()).mappings().first()
            if row is None:
                return jsonify(error='Brand not found.'), 404
            if data.get('revision') != row['revision']:
                return jsonify(error='This brand has changed. Reopen the latest record before saving.'), 409
            old_name = row['name']
            connection.execute(
                brands.update()
                .where(brands.c.id == brand_id)
                .values(lookup_key=key, name=details['name'], revision=row['revision'] + 1)
            )
            if old_name != details['name']:
                linked_models = connection.execute(select(models).where(models.c.brand_name == old_name)).mappings().all()
                for model_row in linked_models:
                    connection.execute(
                        models.update()
                        .where(models.c.id == model_row['id'])
                        .values(
                            brand_name=details['name'],
                            lookup_key=_master_key(details['name'], model_row['name']),
                        )
                    )
            row = connection.execute(select(brands).where(brands.c.id == brand_id)).mappings().one()
        return jsonify(serialize_brand(row))
    except ValueError as error:
        return jsonify(error=str(error)), 400
    except IntegrityError:
        return jsonify(error='This brand already exists.'), 409


@product_api.get('/api/models')
@require_login()
def list_models():
    with db() as connection:
        rows = connection.execute(select(models).order_by(models.c.name, models.c.brand_name, models.c.id)).mappings().all()
    return jsonify([serialize_model(row) for row in rows])


@product_api.post('/api/models')
@require_login()
def create_model():
    try:
        details = model_details(request.get_json(silent=True))
        key = _master_key(details['brandName'], details['name'])
        with db() as connection:
            cursor = connection.execute(
                models.insert().values(
                    lookup_key=key,
                    brand_name=details['brandName'],
                    name=details['name'],
                    created_by=g.user['id'],
                    revision=1,
                )
            )
            row = connection.execute(select(models).where(models.c.id == cursor.inserted_primary_key[0])).mappings().one()
        return jsonify(serialize_model(row)), 200
    except ValueError as error:
        return jsonify(error=str(error)), 400
    except IntegrityError:
        return jsonify(error='This model already exists.'), 409


@product_api.put('/api/models/<int:model_id>')
@require_login(admin=True)
def update_model(model_id):
    try:
        data = request.get_json(silent=True)
        details = model_details(data)
        key = _master_key(details['brandName'], details['name'])
        with db() as connection:
            row = connection.execute(select(models).where(models.c.id == model_id).with_for_update()).mappings().first()
            if row is None:
                return jsonify(error='Model not found.'), 404
            if data.get('revision') != row['revision']:
                return jsonify(error='This model has changed. Reopen the latest record before saving.'), 409
            connection.execute(
                models.update()
                .where(models.c.id == model_id)
                .values(
                    lookup_key=key,
                    brand_name=details['brandName'],
                    name=details['name'],
                    revision=row['revision'] + 1,
                )
            )
            row = connection.execute(select(models).where(models.c.id == model_id)).mappings().one()
        return jsonify(serialize_model(row))
    except ValueError as error:
        return jsonify(error=str(error)), 400
    except IntegrityError:
        return jsonify(error='This model already exists.'), 409
