import pytest


@pytest.mark.parametrize(
    "query",
    ["cannot pay fees", "can't pay fees", "pay my fees"],
)
def test_fee_payment_search_returns_financial_assistance_schemes(client, query):
    response = client.get("/api/v1/services", params={"q": query})

    assert response.status_code == 200
    assert {service["slug"] for service in response.json()} == {
        "emergency-fee-relief",
        "learning-continuity-grant",
        "fee-extension",
    }
