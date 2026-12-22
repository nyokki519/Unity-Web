"""30 independent browser clients exercise capacity, live sync, admin removal and profile privacy."""
import argparse
import zipfile
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:3000')
args = parser.parse_args()

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--no-sandbox'])
    contexts = []
    pages = []
    rate_limit_responses = []

    def new_client(viewport=None):
        context = browser.new_context(viewport=viewport or {'width': 390, 'height': 844})
        contexts.append(context)
        page = context.new_page()
        page.on('response', lambda response: rate_limit_responses.append(response.url)
                if response.status == 429 else None)
        page.set_default_timeout(15000)
        pages.append(page)
        return page

    host = new_client({'width': 1280, 'height': 900})
    host.goto(args.url + '/profile.html', wait_until='domcontentloaded')
    host.locator('details.profile-entry-create summary').click()
    create = host.locator('details.profile-entry-create form')
    create.locator('input[name=name]').fill('Host')
    create.get_by_role('button', name='自己紹介ルームを作成').click()
    expect(host.locator('#profile-room-list')).to_be_visible()
    code = host.locator('.profile-room-code').inner_text()
    expect(host.locator('#profile-room-count')).to_contain_text('1 / 30 人')
    expect(host.locator('#profile-admin-count')).to_contain_text('参加者 1/30人')

    # Keep 29 genuinely separate browser contexts alive at once.
    guests = []
    for index in range(29):
        guest = new_client()
        guest.goto(args.url + f'/profile.html?room={code}', wait_until='domcontentloaded')
        guest.locator('form input').fill(f'Guest {index + 1}')
        guest.get_by_role('button', name='このルームに参加').click()
        expect(guest.locator('#profile-room-list')).to_be_visible()
        expect(guest.locator('#profile-room-admin')).to_have_count(0)
        expect(guest.locator('#profile-admin-members button[data-member-id]')).to_have_count(0)
        guests.append(guest)

    # All 30 browser clients must converge on the same participant list.
    expect(host.locator('#profile-room-count')).to_contain_text('30 / 30 人', timeout=20000)
    expect(host.locator('#profile-admin-count')).to_contain_text('参加者 30/30人')
    expect(host.locator('#profile-admin-members button[data-member-id]')).to_have_count(29)
    for guest in guests:
        expect(guest.locator('#profile-participants .profile-person')).to_have_count(30, timeout=20000)
        expect(guest.locator('#profile-room-count')).to_contain_text('30 / 30 人')

    # A 31st independent client is rejected by the server, not just hidden by the UI.
    overflow = new_client()
    overflow.goto(args.url + f'/profile.html?room={code}', wait_until='domcontentloaded')
    overflow.locator('form input').fill('Guest 31')
    overflow.get_by_role('button', name='このルームに参加').click()
    expect(overflow.locator('#profile-toast')).to_contain_text('このルームは満員です。')
    expect(overflow.locator('#profile-room-list')).to_have_count(0)
    contexts.remove(overflow.context)
    overflow.context.close()

    # A non-host cannot remove another member even by calling the protected API directly.
    non_host_result = guests[0].evaluate("""async (targetId) => {
      const own = JSON.parse(localStorage.getItem('unity-profile-session'));
      const response = await fetch('/api/profile/rooms/' + own.code + '/members/' + encodeURIComponent(targetId), {
        method: 'DELETE', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({memberId:own.memberId, token:own.token})
      });
      return {status:response.status, data:await response.json()};
    }""", guests[1].evaluate("() => JSON.parse(localStorage.getItem('unity-profile-session')).memberId"))
    assert non_host_result['status'] == 403
    assert non_host_result['data']['error'] == 'HOST_ONLY'

    # Publish from a guest and verify another independent participant can view the card.
    form = guests[0].locator('form.profile-form').last
    values = {
        'work':'会社員', 'effort':'英語学習', 'goal':'世界一周',
        'values':'誠実さ', 'hobbies':'カフェ巡り',
        'lookingFor':'一緒に成長できる人', 'canHelp':'写真撮影'
    }
    for field, value in values.items():
        form.locator(f'textarea[name={field}]').fill(value)
    form.locator('input[name=goals]').first.check()
    publish = guests[0].get_by_role('button', name='ルームのみんなに公開する')
    publish.click()
    expect(publish).to_be_enabled(timeout=15000)
    host_card = host.locator('#profile-participants .profile-person:has(> strong:text-is("Guest 1"))')
    expect(host_card.get_by_role('button', name='シートを見る')).to_be_visible(timeout=20000)
    # The host-only export endpoint returns published profiles and rejects participants.
    guest_session = guests[1].evaluate("() => JSON.parse(localStorage.getItem('unity-profile-session'))")
    guest_export = guests[1].evaluate("""async (session) => {
      const response = await fetch('/api/profile/rooms/' + session.code + '/export?memberId=' + encodeURIComponent(session.memberId), {
        headers: {Authorization: 'Bearer ' + session.token}
      });
      return {status: response.status, data: await response.json()};
    }""", guest_session)
    assert guest_export['status'] == 403
    assert guest_export['data']['error'] == 'HOST_ONLY'
    expect(host.locator('#profile-bulk-download')).to_be_visible()
    with host.expect_download() as download_info:
        host.locator('#profile-bulk-download').click()
    archive_download = download_info.value
    with zipfile.ZipFile(archive_download.path()) as archive:
        names = archive.namelist()
        assert len(names) == 1, names
        assert names[0].endswith('_Guest_1.png'), names
        assert archive.read(names[0]).startswith(b'\x89PNG\r\n\x1a\n')

    # A user cancellation from the iOS-style share sheet must not be reported as success.
    host.evaluate("""() => {
      Object.defineProperty(navigator, 'canShare', {configurable:true, value:() => true});
      Object.defineProperty(navigator, 'share', {configurable:true, value:async () => {
        const error = new Error('Share cancelled');
        error.name = 'AbortError';
        throw error;
      }});
    }""")
    host.locator('#profile-bulk-download').click()
    expect(host.locator('#profile-toast')).to_contain_text('ZIPの保存をキャンセルしました。')
    expect(host.locator('#profile-toast')).not_to_contain_text('共有しました')
    expect(host.locator('#profile-toast')).not_to_contain_text('ダウンロードを開始しました')

    host_card.get_by_role('button', name='シートを見る').click()
    image = host.locator('.profile-preview-modal img.profile-template')
    expect(image).to_be_visible()
    expect(image).to_have_js_property('complete', True)
    assert image.evaluate('(img) => img.naturalWidth > 0 && img.naturalHeight > 0')
    expect(host.locator('.profile-preview-modal').get_by_role('button', name='PNG画像を保存')).to_be_visible()

    # Participants may view another member's published sheet, but cannot save it.
    guest_one_card = guests[1].locator('#profile-participants .profile-person:has(> strong:text-is("Guest 1"))')
    guest_one_view = guest_one_card.get_by_role('button', name='シートを見る')
    expect(guest_one_view).to_be_visible(timeout=20000)
    guest_one_view.click()
    guest_one_modal = guests[1].locator('.profile-preview-modal')
    expect(guest_one_modal.locator('img.profile-template')).to_be_visible()
    expect(guests[1].locator('#profile-bulk-download')).to_have_count(0)
    expect(guest_one_modal.get_by_role('button', name='PNG画像を保存')).to_have_count(0)
    expect(guest_one_modal).to_contain_text('他の参加者のシートは閲覧のみです。画像の保存はできません。')

    # A participant retains PNG saving for their own sheet.
    guests[0].get_by_role('button', name='完成画像をプレビュー').click()
    own_modal = guests[0].locator('.profile-preview-modal')
    expect(own_modal.locator('img.profile-template')).to_be_visible()
    expect(own_modal.get_by_role('button', name='PNG画像を保存')).to_be_visible()

    # A late joiner's admin control is present; removing them removes the stale button.
    late_id = guests[-1].evaluate("() => JSON.parse(localStorage.getItem('unity-profile-session')).memberId")
    late_button = host.locator(f'#profile-admin-members button[data-member-id="{late_id}"]')
    expect(late_button).to_be_visible()
    host.once('dialog', lambda dialog: dialog.accept())
    late_button.click()
    expect(host.locator(f'#profile-admin-members button[data-member-id="{late_id}"]')).to_have_count(0, timeout=15000)
    expect(host.locator('#profile-room-count')).to_contain_text('29 / 30 人', timeout=15000)
    expect(host.locator('#profile-admin-members button[data-member-id]')).to_have_count(28)

    # The removed member can rejoin, and the live admin list is rebuilt from server state.
    rejoin = new_client()
    rejoin.goto(args.url + f'/profile.html?room={code}', wait_until='domcontentloaded')
    rejoin.locator('form input').fill('Guest 29')
    rejoin.get_by_role('button', name='このルームに参加').click()
    expect(rejoin.locator('#profile-room-list')).to_be_visible()
    expect(host.locator('#profile-room-count')).to_contain_text('30 / 30 人', timeout=15000)
    rejoined_id = rejoin.evaluate("() => JSON.parse(localStorage.getItem('unity-profile-session')).memberId")
    expect(host.locator(f'#profile-admin-members button[data-member-id="{rejoined_id}"]')).to_be_visible()

    # Voluntary leave and rejoin removes the old published card and returns it as unpublished.
    leave_button = guests[0].get_by_role('button', name='このルームから退出する')
    guests[0].once('dialog', lambda dialog: dialog.accept())
    leave_button.click()
    expect(guests[0].locator('details.profile-entry-create')).to_be_visible()
    expect(host.locator('#profile-room-count')).to_contain_text('29 / 30 人', timeout=15000)
    guests[0].goto(args.url + f'/profile.html?room={code}', wait_until='domcontentloaded')
    guests[0].locator('form input').fill('Guest 1')
    guests[0].get_by_role('button', name='このルームに参加').click()
    expect(guests[0].locator('#profile-room-list')).to_be_visible()
    expect(host.locator('#profile-room-count')).to_contain_text('30 / 30 人', timeout=15000)
    unpublished = host.locator('#profile-participants .profile-person:has(> strong:text-is("Guest 1"))')
    expect(unpublished).to_contain_text('未公開', timeout=15000)
    expect(unpublished.get_by_role('button', name='シートを見る')).to_have_count(0)

    # 30 clients polling every five seconds stay below the shared per-IP limiter.
    assert not rate_limit_responses, f'Unexpected HTTP 429 responses: {rate_limit_responses}'
    print('PASS: 30 independent browser clients, 31st rejected, sync, 429-free polling, publish/privacy, host-only removal, stale-control cleanup, leave/rejoin', flush=True)

    for context in reversed(contexts):
        context.close()
    browser.close()
