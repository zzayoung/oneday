'''Run after tools/build_lite.py with Python Playwright and Chromium.'''
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

DEMO = Path(__file__).resolve().parents[2] / 'dist/lite/OneDay-Lite-本机体验版.html'


def drag(session, locator, dx, dy):
    rect = locator.bounding_box()
    x, y = rect['x'] + rect['width'] / 2, rect['y'] + rect['height'] / 2
    for step in range(7):
        session.send('Input.dispatchTouchEvent', {
            'type': 'touchStart' if step == 0 else 'touchMove',
            'touchPoints': [{'x': x + dx * step / 6, 'y': y + dy * step / 6}],
        })
    session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})


def check_canvas(browser, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height},
                            is_mobile=True, has_touch=True, locale='zh-CN')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(DEMO.as_uri())
    page.wait_for_function('OneDayLite.store.state.loaded')
    page.evaluate('''()=>{
        const graph=OneDayDiagramCore.create('mindmap','核对合同');
        graph.nodes[1].height=112;
        OneDayDiagramCore.layout(graph);
        const task={_id:'test',任务标题:graph.title,任务类型:'主任务',
            任务状态:'收集（未开始）',任务详情:OneDayDiagramCore.encode(graph)};
        const tables={tasks:[task],logs:[],tags:[],links:[],cal:[],sets:[],notes:[]};
        localStorage.setItem('oneday.lite.v1.local-data',JSON.stringify(tables));
    }''')
    page.reload()
    page.wait_for_function('OneDayLite.store.state.loaded')
    page.evaluate("OneDayLite.openTask('test')")
    find = page.locator
    find('[data-task-pane="canvas"]').tap()
    session = page.context.new_cdp_session(page)
    find('.diagram-node').filter(has_text='想法').tap()
    drag(session, find('.selected .diagram-resize'), -43, 20)
    rect = find('.selected .diagram-node-shape rect')
    expect(rect).not_to_have_attribute('width', '180')
    radii = rect.evaluate('''r => {
        const m=r.getScreenCTM();
        return [r.rx.baseVal.value*m.a, r.ry.baseVal.value*m.d];
    }''')
    assert radii[0] > 0 and abs(radii[0]-radii[1]) < .02, radii
    find('[data-diagram-action="undo"]').tap()
    find('.diagram-node').filter(has_text='行动').tap()
    for i, (port, dx, dy, kind) in enumerate([
        ('bottom', 0, 80, 'topic'), ('right', 98, -38, 'decision')
    ]):
        drag(session, find('.selected .port-' + port), dx, dy)
        find('[data-drop-kind="' + kind + '"]').tap()
        expect(find('.diagram-node')).to_have_count(5 + i)
        expect(find('.diagram-edge')).to_have_count(4 + i)
        expect(find('.diagram-node.selected')).to_be_in_viewport(ratio=.97)
        expect(find('[role="dialog"]:visible')).to_have_count(1)
    assert not errors, errors
    page.close()
    print('PASS', width)


if __name__ == '__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.getenv('ONEDAY_BROWSER'))
        for width, height in [(320, 660), (390, 844)]:
            check_canvas(browser, width, height)
        browser.close()
