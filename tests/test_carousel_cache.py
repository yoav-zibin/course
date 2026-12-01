"""Public carousel reads stay available through refreshes and publication bursts."""

import datetime as dt
import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from unittest.mock import patch

from game_platform.tests.fake_firestore import query_store
from game_platform.tests.helpers import Api


def setup_catalog():
    store = query_store('carousel-cache')
    api = Api(store=store)
    owner = api.new_user('catalog reader')
    template = store.get_game(api.new_game(owner=owner))
    # Keep the game outside the rolling "new" row so only cache time changes.
    api.platform._clock = lambda: template.created_at + dt.timedelta(days=8)
    clock = [0.0]
    jobs = []
    store._game_catalog_cache.clear()
    store._game_catalog_cache._clock = lambda: clock[0]
    store._game_catalog_cache._submit = jobs.append
    return store, api, owner, template, clock, jobs


def test_carousel_cache_is_shared_and_keeps_serving_during_background_refresh():
    store, api, owner, game, clock, jobs = setup_catalog()
    try:
        # A normal edit may both rewrite and remove stored code chunks.
        # Neither operation changes public catalog visibility.
        store.put_game_version(replace(game, code=game.code + ' ' * 200_000))
        path = '/v2/games/carousels/miscellaneous'
        before = api.ok('GET', path)
        assert before['items'][0]['name'] == game.name
        with patch.object(store, '_run_query', wraps=store._run_query) as query:
            # Account and language headers cannot cause another catalog load.
            assert api.ok('GET', path, as_user=owner) == before
            assert api.client.get(path, headers={'Accept-Language':'es'}).json() == before
            store.put_game_version(replace(game, name='Updated catalog title'))
            assert api.ok('GET', path) == before
            clock[0] = 179
            assert api.ok('GET', path) == before
            assert not jobs
            query.assert_not_called()

            clock[0] = 181
            assert api.ok('GET', path) == before
            assert len(jobs) == 1
            loading, release = threading.Event(), threading.Event()
            run_query = store._run_query

            def blocked_refresh(*args, **kwargs):
                loading.set()
                assert release.wait(5)
                return run_query(*args, **kwargs)

            with patch.object(store, '_run_query', side_effect=blocked_refresh):
                with ThreadPoolExecutor(max_workers=1) as pool:
                    refresh = pool.submit(jobs.pop())
                    assert loading.wait(5)
                    try:
                        # The refresh is waiting on Firestore, but cached API
                        # requests and other category pages still complete.
                        assert api.ok('GET', path) == before
                        assert api.ok('GET', '/v2/games/carousels/new')['items'] == []
                        assert not jobs
                    finally:
                        release.set()
                    refresh.result(timeout=5)
            assert api.ok('GET', path)['items'][0]['name'] == 'Updated catalog title'
            assert query.call_count == 1
    finally:
        api.client.close()
        store.close()


def test_failed_carousel_refresh_retains_the_last_response_and_retries_later():
    store, api, _, game, clock, jobs = setup_catalog()
    try:
        path = '/v2/games/carousels/miscellaneous'
        before = api.ok('GET', path)
        store.put_game_version(replace(game, name='Recovered catalog title'))
        clock[0] = 181
        assert api.ok('GET', path) == before
        assert len(jobs) == 1
        with patch.object(store, '_run_query', side_effect=RuntimeError('Firestore unavailable')):
            jobs.pop()()
        assert api.ok('GET', path) == before
        assert not jobs
        clock[0] = 362
        assert api.ok('GET', path) == before
        assert len(jobs) == 1
        jobs.pop()()
        assert api.ok('GET', path)['items'][0]['name'] == 'Recovered catalog title'
    finally:
        api.client.close()
        store.close()


def test_carousel_visibility_removals_clear_even_an_expired_snapshot():
    for action in ('unpublish', 'delete'):
        store, api, _, game, clock, jobs = setup_catalog()
        try:
            path = '/v2/games/carousels/miscellaneous'
            assert api.ok('GET', path)['items']
            clock[0] = 181
            assert api.ok('GET', path)['items']
            assert len(jobs) == 1
            if action == 'unpublish':
                store.set_game_published(game.id, False)
            else:
                store.delete_game(game.id)
            assert api.ok('GET', path)['items'] == []
            jobs.pop()()
            assert api.ok('GET', path)['items'] == []
        finally:
            api.client.close()
            store.close()
