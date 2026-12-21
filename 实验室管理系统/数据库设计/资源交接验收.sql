-- 在已加载 schema.sql 的测试库运行。所有业务行最终回滚，identity 序列会向前推进。
BEGIN;
SET LOCAL search_path = lab_mgmt, pg_catalog;

-- 同一笔操作内强制检查延迟约束。发生预期错误时，子事务回滚整笔试写。
CREATE FUNCTION pg_temp.expect_rejection(command text, expected_state text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE command;
        SET CONSTRAINTS ALL IMMEDIATE;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE = expected_state THEN RETURN; END IF;
        RAISE;
    END;
    RAISE EXCEPTION '应收到 SQLSTATE %，实际通过：%', expected_state, command;
END $$;

DO $$
DECLARE
    lab bigint;
    actor bigint;
    project_no bigint;
    task_no bigint;
    device bigint;
    req bigint;
    loan bigint;
    repair bigint;
    tag text := gen_random_uuid()::text;
    snap jsonb := '{"project_name":"项目甲","task_name":"测量","asset_code":"D01","asset_name":"示波器","user_name":"王工"}';
BEGIN
    INSERT INTO laboratory (code, name) VALUES (tag, '验收实验室') RETURNING id INTO lab;
    INSERT INTO employee (employee_no, name) VALUES (tag, '王工') RETURNING id INTO actor;
    INSERT INTO lab_member VALUES (lab, actor, true);
    INSERT INTO project (lab_id, name, lead_id) VALUES (lab, '项目甲', actor) RETURNING id INTO project_no;
    INSERT INTO project_member VALUES (lab, project_no, actor, true);
    INSERT INTO task (lab_id, project_id, name, owner_id) VALUES (lab, project_no, '测量', actor) RETURNING id INTO task_no;
    INSERT INTO asset (lab_id, code, name, kind, home_location)
    VALUES (lab, 'D01', '示波器', 'equipment', 'A柜') RETURNING id INTO device;
    INSERT INTO equipment_spec (asset_id, category, model, stored_at) VALUES (device, '仪器', 'X1', 'A柜');
    INSERT INTO equipment_accessory VALUES (device, 1, '探头', 2);

    INSERT INTO resource_request (lab_id, task_id, asset_id, applicant_id, purpose, due_on, snapshot)
    VALUES (lab, task_no, device, actor, '测量', current_date, snap) RETURNING id INTO req;
    PERFORM pg_temp.expect_rejection(format(
        'UPDATE resource_request SET status=''approved'', decided_at=now(), decided_by=%s WHERE id=%s', actor, req), '23514');
    INSERT INTO resource_use (request_id, lab_id, task_id, asset_id, kind, user_id, snapshot, issued_by, issue_condition)
    VALUES (req, lab, task_no, device, 'equipment', actor, snap, actor, '完好') RETURNING id INTO loan;
    INSERT INTO use_accessory (use_id, line_no, name, issued_qty)
    SELECT loan, line_no, name, quantity FROM equipment_accessory WHERE asset_id = device;
    UPDATE resource_request SET status='approved', decided_at=now(), decided_by=actor WHERE id=req;
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;

    UPDATE equipment_accessory SET quantity=3 WHERE asset_id=device AND line_no=1;
    IF (SELECT issued_qty FROM use_accessory WHERE use_id=loan AND line_no=1) <> 2 THEN
        RAISE EXCEPTION '标准清单变化影响了历史交出数量';
    END IF;
    PERFORM pg_temp.expect_rejection(format(
        'INSERT INTO use_accessory (use_id,line_no,name,issued_qty) VALUES (%s,2,''电源线'',1)', loan), '23514');
    PERFORM pg_temp.expect_rejection(format(
        'INSERT INTO maintenance (lab_id,asset_id,fault,public_summary,handler_id) VALUES (%s,%s,''故障'',''检修'',%s)',
        lab, device, actor), '23514');
    PERFORM pg_temp.expect_rejection(format(
        'UPDATE asset SET retired_at=now(), retired_by=%s, retirement_reason=''报废'' WHERE id=%s', actor, device), '23514');
    PERFORM pg_temp.expect_rejection(format(
        'UPDATE use_accessory SET returned_qty=1,damaged_qty=0 WHERE use_id=%s', loan), '23514');

    UPDATE use_accessory SET returned_qty=1, damaged_qty=0, return_note='少一根' WHERE use_id=loan;
    PERFORM pg_temp.expect_rejection(format(
        'UPDATE resource_use SET released_at=now(),released_by=%s,release_result=''normal'',release_note=''核对'',stored_on_return=''A柜'' WHERE id=%s',
        actor, loan), '23514');
    PERFORM pg_temp.expect_rejection(format(
        'UPDATE resource_use SET released_at=now(),released_by=%s,release_result=''fault'',release_note=''少一根'',stored_on_return=''A柜'' WHERE id=%s',
        actor, loan), '23514');

    UPDATE resource_use SET released_at=now(), released_by=actor, release_result='fault',
        release_note='缺一根探头', stored_on_return='A柜' WHERE id=loan;
    INSERT INTO maintenance (lab_id, asset_id, source_use_id, fault, public_summary, handler_id)
    VALUES (lab, device, loan, '缺一根探头', '待补配件', actor) RETURNING id INTO repair;
    SET CONSTRAINTS ALL IMMEDIATE;
    IF (SELECT status FROM asset_status WHERE id=device) <> 'maintenance' THEN RAISE EXCEPTION '异常交回后应处于维修中'; END IF;
    PERFORM pg_temp.expect_rejection(format('UPDATE use_accessory SET issued_qty=5 WHERE use_id=%s', loan), '55000');
    UPDATE maintenance SET closed_at=now(), closed_by=actor, outcome='repaired', resolution='探头已补齐' WHERE id=repair;
    IF (SELECT status FROM asset_status WHERE id=device) <> 'available' THEN RAISE EXCEPTION '修复后应可借'; END IF;

    -- 第二笔借用按新标准实交三根，并正常收回三根。
    SET CONSTRAINTS ALL DEFERRED;
    INSERT INTO resource_request (lab_id, task_id, asset_id, applicant_id, purpose, due_on, snapshot)
    VALUES (lab, task_no, device, actor, '复测', current_date, snap) RETURNING id INTO req;
    INSERT INTO resource_use (request_id, lab_id, task_id, asset_id, kind, user_id, snapshot, issued_by, issue_condition)
    VALUES (req, lab, task_no, device, 'equipment', actor, snap, actor, '完好') RETURNING id INTO loan;
    INSERT INTO use_accessory (use_id, line_no, name, issued_qty)
    SELECT loan, line_no, name, quantity FROM equipment_accessory WHERE asset_id=device;
    UPDATE resource_request SET status='approved', decided_at=now(), decided_by=actor WHERE id=req;
    SET CONSTRAINTS ALL IMMEDIATE;
    SET CONSTRAINTS ALL DEFERRED;
    UPDATE resource_use SET released_at=now(), released_by=actor, release_result='normal',
        release_note='功能与配件齐全', stored_on_return='B柜' WHERE id=loan;
    UPDATE use_accessory SET returned_qty=3, damaged_qty=0 WHERE use_id=loan;
    UPDATE equipment_spec SET stored_at='B柜' WHERE asset_id=device;
    SET CONSTRAINTS ALL IMMEDIATE;
    IF (SELECT status FROM asset_status WHERE id=device) <> 'available' THEN RAISE EXCEPTION '正常交回应可借'; END IF;
END $$;
ROLLBACK;
