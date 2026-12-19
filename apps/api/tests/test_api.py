import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock
import pytest
from fastapi.testclient import TestClient
from app.main import app, requests
from app.schemas import Interpretation

SCENE={'objects':[{'id':'cube-1','name':'Cube 01','kind':'cube','position':[0,1,0],'rotation':[0,0,0],'scale':[1,1,1],'color':'#a7c8ae'}],'selectedId':'cube-1'}
BODY={'transcript':'make it blue','scene':SCENE}
@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv('ANTHROPIC_API_KEY',raising=False)
    requests.clear()
    with TestClient(app) as client:
        yield client

def provider(payload):
    app.state.client=SimpleNamespace(messages=SimpleNamespace(parse=AsyncMock(return_value=SimpleNamespace(parsed_output=payload))),close=AsyncMock())

def result(operations):
    return Interpretation.model_validate({'operations':operations,'confidence':.9,'clarification':None,'requiresConfirmation':False,'engine':'claude'})

def test_missing_key(client):
    assert client.get('/api/health').json()['claudeConfigured'] is False
    assert client.post('/api/interpret',json=BODY).status_code==503

def test_valid_interpretation(client):
    provider(result([{'type':'color','targetId':'cube-1','color':'#739bc9'}]))
    response=client.post('/api/interpret',json=BODY)
    assert response.status_code==200
    assert response.json()['engine']=='claude'
    assert response.json()['clarification'] is None

def test_invented_id_rejected(client):
    provider(result([{'type':'delete','targetId':'fake'}]))
    assert client.post('/api/interpret',json=BODY).status_code==502

def test_timeout(client):
    provider(None)
    app.state.client.messages.parse.side_effect=asyncio.TimeoutError()
    assert client.post('/api/interpret',json=BODY).status_code==504

def test_invalid_result(client):
    provider(None)
    assert client.post('/api/interpret',json=BODY).status_code==502

def test_unsupported_actions():
    with pytest.raises(ValueError):
        result([{'type':'execute_javascript','code':'alert(1)'}])

def test_confirmation_enforced(client):
    provider(result([{'type':'delete','targetId':'cube-1'}]))
    assert client.post('/api/interpret',json=BODY).json()['requiresConfirmation'] is True

def test_request_validation(client):
    assert client.post('/api/interpret',json={**BODY,'transcript':'a'*2001}).status_code==422
    assert client.post('/api/interpret',json={**BODY,'scene':{**SCENE,'selectedId':'unknown'}}).status_code==422

def test_body_size_limit(client):
    assert client.post('/api/interpret',content='x'*65537).status_code==413

def test_cors(client):
    response=client.options('/api/interpret',headers={'Origin':'https://untrusted.example','Access-Control-Request-Method':'POST'})
    assert response.status_code==400

def test_global_rate_limit(client):
    for _ in range(30):
        assert client.post('/api/interpret',json=BODY).status_code==503
    assert client.post('/api/interpret',json=BODY).status_code==429

def test_provider_rate_limit(client):
    import anthropic
    import httpx
    provider(None)
    app.state.client.messages.parse.side_effect=anthropic.RateLimitError('rate limited',response=httpx.Response(429,request=httpx.Request('POST','https://api.anthropic.com/v1/messages')),body={})
    assert client.post('/api/interpret',json=BODY).status_code==429

def test_invalid_schema_even_if_constructed_by_provider(client):
    invalid=Interpretation.model_construct(operations=[],confidence=999,clarification=None,requiresConfirmation=False,engine='claude')
    provider(invalid)
    assert client.post('/api/interpret',json=BODY).status_code==502
