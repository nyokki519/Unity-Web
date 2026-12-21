"""Browser regression for the self-introduction room's live admin list and published-card image."""
import argparse
from playwright.sync_api import sync_playwright, expect

parser=argparse.ArgumentParser()
parser.add_argument('--url',default='http://127.0.0.1:3000')
args=parser.parse_args()

with sync_playwright() as p:
    browser=p.chromium.launch(args=['--no-sandbox'])
    host_context=browser.new_context(viewport={'width':1280,'height':900})
    guest_context=browser.new_context(viewport={'width':390,'height':844})
    host=host_context.new_page()
    guest=guest_context.new_page()

    host.goto(args.url+'/profile.html',wait_until='networkidle')
    host.locator('details.profile-entry-create summary').click()
    create=host.locator('details.profile-entry-create form')
    create.locator('input[name=name]').fill('Host')
    create.get_by_role('button',name='自己紹介ルームを作成').click()
    expect(host.locator('#profile-room-list')).to_be_visible()
    code=host.locator('.profile-room-code').inner_text()
    expect(host.locator('#profile-room-count')).to_contain_text('1 / 30 人')
    expect(host.locator('#profile-admin-count')).to_contain_text('参加者 1/30人')

    # Join only after the host admin UI has already rendered.
    guest.goto(args.url+f'/profile.html?room={code}',wait_until='networkidle')
    guest.locator('form input').fill('Guest')
    guest.get_by_role('button',name='このルームに参加').click()
    expect(guest.locator('#profile-room-list')).to_be_visible()
    expect(host.locator('#profile-room-count')).to_contain_text('2 / 30 人',timeout=12000)
    expect(host.locator('#profile-admin-count')).to_contain_text('参加者 2/30人')
    expect(host.locator('#profile-admin-members button[data-member-id]')).to_have_count(1)

    # Publish a complete profile and open its generated PNG from another participant.
    form=host.locator('form.profile-form').last
    values={
        'work':'会社員','effort':'英語学習','goal':'世界一周',
        'values':'誠実さ','hobbies':'カフェ巡り',
        'lookingFor':'一緒に成長できる人','canHelp':'写真撮影'
    }
    for field,value in values.items():
        form.locator(f'textarea[name={field}]').fill(value)
    form.locator('input[name=goals]').first.check()
    # The publish action performs and awaits its own save. Do not race it with
    # a separate manual-save click; that can make saveProfile() reject as busy.
    publish_button=host.get_by_role('button',name='ルームのみんなに公開する')
    publish_button.click()
    expect(publish_button).to_be_enabled(timeout=12000)
    guest_view=guest.locator('#profile-participants .profile-person').filter(has_text='Host')
    expect(guest_view.get_by_role('button',name='シートを見る')).to_be_visible(timeout=12000)
    guest_view.get_by_role('button',name='シートを見る').click()
    image=guest.locator('.profile-preview-modal img.profile-template')
    expect(image).to_be_visible()
    expect(image).to_have_js_property('complete',True)
    assert image.evaluate('(img)=>img.naturalWidth>0 && img.naturalHeight>0')

    # Removing the late joiner updates the admin controls and participant count.
    host.once('dialog',lambda dialog:dialog.accept())
    host.locator('#profile-admin-members button[data-member-id]').click()
    expect(host.locator('#profile-admin-members button[data-member-id]')).to_have_count(0,timeout=12000)
    expect(host.locator('#profile-room-count')).to_contain_text('1 / 30 人')
    print('PASS profile room: shared 30-person display, late-join admin action, publish and image viewing',flush=True)

    host_context.close()
    guest_context.close()
    browser.close()
