import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock
import pytest
from fastapi.testclient import TestClient
from app.main import app, requests
from app.openai_plan import ProviderPlan

SCENE={'objects':[{'id':'cube-1','name':'Cube 01','kind':'cube','position':[0,1,0],'rotation':[0,0,0],'scale':[1,1,1],'color':'#a7c8ae'}],'selectedId':'cube-1'}
BODY={'transcript':'make it blue','scene':SCENE}
@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv('OPENAI_API_KEY',raising=False)
    requests.clear()
    with TestClient(app) as client:
        yield client

def provider(payload):
    app.state.client=SimpleNamespace(responses=SimpleNamespace(parse=AsyncMock(return_value=SimpleNamespace(output_parsed=payload))),close=AsyncMock())

def result(operations):
    return ProviderPlan.model_validate({'operations':operations,'confidence':.9,'clarification':None})

def test_missing_key(client):
    assert client.get('/api/health').json()['openaiConfigured'] is False
    assert client.post('/api/interpret',json=BODY).status_code==503

def test_valid_interpretation(client):
    provider(result([{'type':'color','targetId':'cube-1','color':'#739bc9'}]))
    response=client.post('/api/interpret',json=BODY)
    assert response.status_code==200
    assert response.json()['engine']=='openai'
    assert response.json()['clarification'] is None

def test_invented_id_rejected(client):
    provider(result([{'type':'delete','targetId':'fake'}]))
    assert client.post('/api/interpret',json=BODY).status_code==502

def test_timeout(client):
    provider(None)
    app.state.client.responses.parse.side_effect=asyncio.TimeoutError()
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
    import openai
    import httpx
    provider(None)
    app.state.client.responses.parse.side_effect=openai.RateLimitError('rate limited',response=httpx.Response(429,request=httpx.Request('POST','https://api.openai.com/v1/responses')),body={})
    assert client.post('/api/interpret',json=BODY).status_code==429

def test_invalid_schema_even_if_constructed_by_provider(client):
    invalid=ProviderPlan.model_construct(operations=[],confidence=999,clarification=None)
    provider(invalid)
    assert client.post('/api/interpret',json=BODY).status_code==502

def test_move_wire_schema_converts_to_sdk_vector(client):
    provider(result([{'type':'move','targetId':'cube-1','delta':[-1,0,0]}]))
    response=client.post('/api/interpret',json=BODY)
    assert response.status_code==200
    assert response.json()['operations'][0]['delta']==[-1,0,0]
    call=app.state.client.responses.parse.call_args.kwargs
    assert call['store'] is False
    assert call['text_format'] is ProviderPlan

def test_clarification_strips_operations(client):
    plan=result([{'type':'delete','targetId':'cube-1'}])
    plan.clarification='Which object?'
    provider(plan)
    response=client.post('/api/interpret',json=BODY)
    assert response.json()['operations']==[]
    assert response.json()['requiresConfirmation'] is False

def test_real_sdk_serialization_with_mock_http_transport(client):
    """Exercise the installed OpenAI SDK and schema conversion without a real key/network."""
    import json
    import openai
    import httpx
    def transport(request):
        payload=json.loads(request.content)
        assert request.url.path=='/v1/responses'
        assert payload['store'] is False
        fmt=payload['text']['format']
        assert fmt['strict'] is True
        def validate_schema(node):
            if isinstance(node,dict):
                assert not {'oneOf','discriminator','prefixItems','default'}.intersection(node)
                if node.get('type')=='object':
                    assert node['additionalProperties'] is False
                    assert set(node['required'])==set(node['properties'])
                for value in node.values():
                    validate_schema(value)
            elif isinstance(node,list):
                for value in node:
                    validate_schema(value)
        validate_schema(fmt['schema'])
        return httpx.Response(200,json={
            'id':'resp_test','object':'response','created_at':0,'model':'gpt-5.4-mini','status':'completed',
            'output':[{'id':'msg_test','type':'message','role':'assistant','status':'completed','content':[
                {'type':'output_text','annotations':[],'text':json.dumps({'operations':[{'type':'color','targetId':'cube-1','color':'#739bc9'}],'confidence':.9,'clarification':None})}
            ]}]
        })
    app.state.client=openai.AsyncOpenAI(api_key='test-not-a-real-key',max_retries=0,http_client=httpx.AsyncClient(transport=httpx.MockTransport(transport)))
    response=client.post('/api/interpret',json=BODY)
    assert response.status_code==200
    assert response.json()['engine']=='openai'
    assert response.json()['operations'][0]['color']=='#739bc9'
