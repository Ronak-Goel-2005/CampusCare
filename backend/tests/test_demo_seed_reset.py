from app.core.security import hash_password
from app.db.models import Application, Notification, PolicyDocument, Profile, Service, User
from app.db.seed import DEMO_USER_EMAILS, DEMO_POLICY_SOURCES, seed_demo_data


def test_reset_reseeds_demo_data_and_preserves_non_demo_account_and_application(db_session):
    external_user = User(
        email="external.student@example.edu",
        password_hash=hash_password("ExternalTestPassword!"),
        role="student",
        is_active=True,
    )
    db_session.add(external_user)
    db_session.flush()
    db_session.add(
        Profile(
            id=external_user.id,
            full_name="External Student",
            role="student",
        )
    )
    db_session.flush()
    fee_extension = db_session.query(Service).filter(Service.slug == "fee-extension").one()
    external_application = Application(
        reference_number="CC-EXTERNAL-KEEP",
        student_id=external_user.id,
        service_id=fee_extension.id,
        status="draft",
        form_data_json={},
    )
    db_session.add(external_application)
    db_session.add(
        Notification(
            user_id=external_user.id,
            event_key="external:keep",
            title="External notification",
            body="This record must remain.",
        )
    )
    meera = db_session.query(User).filter(User.email == "meera@example.edu").one()
    meera.profile.full_name = "Modified Demo Profile"
    fee_extension.is_active = False
    db_session.commit()

    seed_demo_data(db_session, demo_password="NewTestDemoPassword!2026", reset_demo=True)

    assert db_session.query(User).filter(User.email == external_user.email).one().id == external_user.id
    preserved_application = (
        db_session.query(Application)
        .filter(Application.reference_number == "CC-EXTERNAL-KEEP")
        .one()
    )
    assert preserved_application.id == external_application.id
    assert preserved_application.status == "draft"
    assert (
        db_session.query(Notification)
        .filter(Notification.user_id == external_user.id, Notification.event_key == "external:keep")
        .count()
        == 1
    )

    demo_users = db_session.query(User).filter(User.email.in_(DEMO_USER_EMAILS)).all()
    demo_user_ids = [user.id for user in demo_users]
    assert len(demo_users) == 10
    assert meera.profile.full_name == "Meera Nair"
    assert fee_extension.is_active is True
    assert (
        db_session.query(Application)
        .filter(Application.student_id.in_(demo_user_ids))
        .count()
        == 3
    )
    assert (
        db_session.query(Notification)
        .filter(Notification.user_id.in_(demo_user_ids))
        .count()
        == 5
    )
    assert (
        db_session.query(PolicyDocument)
        .filter(PolicyDocument.source_name.in_(DEMO_POLICY_SOURCES))
        .count()
        == len(DEMO_POLICY_SOURCES)
    )
