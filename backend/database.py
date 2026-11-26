from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache

from flask import current_app
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, MetaData, Numeric, String, Table, Text, cast, create_engine, func, select, text
from sqlalchemy.dialects.mysql import insert
from sqlalchemy.dialects.mysql import LONGTEXT
from sqlalchemy.engine import URL

metadata = MetaData()
quotations = Table(
    'quotations', metadata,
    Column('id', Integer, primary_key=True, autoincrement=True),
    Column('number', String(32), unique=True),
    Column('date', String(10), nullable=False),
    Column('customer', Text, nullable=False),
    Column('total', Numeric(18, 2), nullable=False),
    Column('payload', LONGTEXT(), nullable=False),
    mysql_engine='InnoDB', mysql_charset='utf8mb4', mysql_collate='utf8mb4_unicode_ci',
)

users = Table(
    'users', metadata,
    Column('id', Integer, primary_key=True, autoincrement=True),
    Column('username', String(80), nullable=False, unique=True),
    Column('name', String(120), nullable=False),
    Column('password_hash', String(255), nullable=False),
    Column('role', String(16), nullable=False),
    Column('active', Boolean, nullable=False, default=True),
    mysql_engine='InnoDB', mysql_charset='utf8mb4', mysql_collate='utf8mb4_unicode_ci',
)

auth_sessions = Table(
    'auth_sessions', metadata,
    Column('token_hash', String(64), primary_key=True),
    Column('user_id', Integer, ForeignKey('users.id'), nullable=False, index=True),
    Column('csrf', String(64), nullable=False),
    Column('expires_at', DateTime, nullable=False),
    mysql_engine='InnoDB',
)

quotation_reviews = Table(
    'quotation_reviews', metadata,
    Column('quote_id', Integer, ForeignKey('quotations.id'), primary_key=True),
    Column('owner_id', Integer, ForeignKey('users.id'), nullable=True, index=True),
    Column('status', String(16), nullable=False, default='pending', index=True),
    Column('revision', Integer, nullable=False, default=1),
    Column('submitted_at', DateTime, nullable=False),
    Column('approved_by', Integer, ForeignKey('users.id'), nullable=True),
    Column('approved_at', DateTime, nullable=True),
    mysql_engine='InnoDB',
)

login_limits = Table(
    'login_limits', metadata,
    Column('key', String(64), primary_key=True),
    Column('attempts', Integer, nullable=False),
    Column('started_at', DateTime, nullable=False),
    mysql_engine='InnoDB',
)

quotation_sequences = Table(
    'quotation_sequences', metadata,
    Column('date', String(10), primary_key=True),
    Column('last_number', Integer, nullable=False),
    mysql_engine='InnoDB',
)

customers = Table(
    'customers', metadata,
    Column('id', Integer, primary_key=True, autoincrement=True),
    Column('lookup_key', String(64), nullable=False, unique=True),
    Column('name', String(200), nullable=False, index=True),
    Column('phone', String(10), nullable=False),
    Column('gst', String(15), nullable=False),
    Column('details', LONGTEXT(), nullable=False),
    Column('created_by', Integer, ForeignKey('users.id'), nullable=True),
    Column('revision', Integer, nullable=False, default=1),
    mysql_engine='InnoDB', mysql_charset='utf8mb4', mysql_collate='utf8mb4_unicode_ci',
)

products = Table(
    'products', metadata,
    Column('id', Integer, primary_key=True, autoincrement=True),
    Column('product_name', String(80), nullable=False, index=True),
    Column('s_no', String(64), nullable=False),
    Column('brand', String(120), nullable=False, index=True),
    Column('model', String(120), nullable=False),
    Column('details', LONGTEXT(), nullable=False),
    Column('created_by', Integer, ForeignKey('users.id'), nullable=True),
    Column('revision', Integer, nullable=False, default=1),
    mysql_engine='InnoDB', mysql_charset='utf8mb4', mysql_collate='utf8mb4_unicode_ci',
)

brands = Table(
    'brands', metadata,
    Column('id', Integer, primary_key=True, autoincrement=True),
    Column('lookup_key', String(64), nullable=False, unique=True),
    Column('name', String(120), nullable=False, index=True),
    Column('created_by', Integer, ForeignKey('users.id'), nullable=True),
    Column('revision', Integer, nullable=False, default=1),
    mysql_engine='InnoDB', mysql_charset='utf8mb4', mysql_collate='utf8mb4_unicode_ci',
)

models = Table(
    'models', metadata,
    Column('id', Integer, primary_key=True, autoincrement=True),
    Column('lookup_key', String(64), nullable=False, unique=True),
    Column('brand_name', String(120), nullable=False, default='', index=True),
    Column('name', String(120), nullable=False, index=True),
    Column('created_by', Integer, ForeignKey('users.id'), nullable=True),
    Column('revision', Integer, nullable=False, default=1),
    mysql_engine='InnoDB', mysql_charset='utf8mb4', mysql_collate='utf8mb4_unicode_ci',
)


def database_url(settings, include_database=True):
    return URL.create(
        'mysql+pymysql', username=settings['DB_USER'], password=settings['DB_PASSWORD'],
        host=settings['DB_HOST'], port=settings['DB_PORT'],
        database=settings['DB_NAME'] if include_database else None,
        query={'charset': 'utf8mb4'},
    )


@lru_cache(maxsize=16)
def _engine(url, timeout):
    engine = create_engine(url, pool_pre_ping=True, pool_recycle=1800,
                           connect_args={'connect_timeout': int(timeout)}, hide_parameters=True)
    metadata.create_all(engine)
    return engine


def get_engine(settings=None):
    settings = current_app.config if settings is None else settings
    timeout = settings['DB_CONNECT_TIMEOUT']
    return _engine(database_url(settings), timeout)


@contextmanager
def db():
    with get_engine().begin() as connection:
        yield connection


def quotation_date(value=None):
    if value is None:
        return datetime.now(timezone(timedelta(hours=5, minutes=30))).date().isoformat()
    try:
        parsed = date.fromisoformat(value)
        if parsed.isoformat() != value:
            raise ValueError()
        return value
    except (ValueError, TypeError):
        raise ValueError('Enter a quotation date in YYYY-MM-DD format.') from None


def next_quotation_number(connection, value=None, reserve=False):
    day = quotation_date(value)
    prefix = day.replace('-', '')
    # Include existing matching numbers when initializing a daily counter.
    maximum = int(connection.execute(select(func.coalesce(func.max(cast(func.substr(quotations.c.number, 9), Integer)), 0))
                                     .where(quotations.c.number.op('REGEXP')(f'^{prefix}[0-9]{{2,}}$'))).scalar_one())
    if reserve:
        connection.execute(insert(quotation_sequences).values(date=day, last_number=maximum + 1)
                           .on_duplicate_key_update(last_number=func.greatest(quotation_sequences.c.last_number + 1, maximum + 1)))
        sequence = connection.execute(select(quotation_sequences.c.last_number).where(quotation_sequences.c.date == day)).scalar_one()
    else:
        current = connection.execute(select(quotation_sequences.c.last_number).where(quotation_sequences.c.date == day)).scalar_one_or_none()
        sequence = max(maximum, int(current or 0)) + 1
    return f'{prefix}{sequence:02d}'
