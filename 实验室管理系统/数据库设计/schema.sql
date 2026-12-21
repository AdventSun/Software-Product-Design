-- 企业研发实验室管理系统 v1.1，PostgreSQL 16，供新库初始化。
BEGIN;
CREATE SCHEMA lab_mgmt;
SET LOCAL search_path TO lab_mgmt, pg_catalog;

CREATE DOMAIN nonblank AS text CHECK (btrim(VALUE) <> '');
CREATE DOMAIN month_key AS date CHECK (extract(day FROM VALUE) = 1);
CREATE DOMAIN meter_value AS numeric(20,6) CHECK (VALUE >= 0 AND VALUE <> 'NaN'::numeric);
CREATE DOMAIN meter_factor AS numeric(16,6) CHECK (VALUE > 0 AND VALUE <> 'NaN'::numeric);
CREATE DOMAIN energy_kwh AS numeric(56,12) CHECK (VALUE >= 0 AND VALUE <> 'NaN'::numeric);
CREATE TYPE asset_kind AS ENUM ('server', 'equipment');

CREATE TABLE laboratory (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code nonblank NOT NULL UNIQUE,
    name nonblank NOT NULL,
    time_zone nonblank NOT NULL DEFAULT 'Asia/Shanghai'
);
CREATE TABLE employee (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_no nonblank NOT NULL UNIQUE,
    name nonblank NOT NULL,
    contact text
);
CREATE TABLE lab_member (
    lab_id bigint NOT NULL REFERENCES laboratory,
    employee_id bigint NOT NULL REFERENCES employee,
    active boolean NOT NULL DEFAULT true,
    PRIMARY KEY (lab_id, employee_id)
);
CREATE TABLE lab_role (
    lab_id bigint NOT NULL,
    employee_id bigint NOT NULL,
    role_code text NOT NULL CHECK (role_code IN ('lab_admin', 'energy_admin')),
    PRIMARY KEY (lab_id, employee_id, role_code),
    FOREIGN KEY (lab_id, employee_id) REFERENCES lab_member
);

CREATE TABLE project (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL REFERENCES laboratory,
    name nonblank NOT NULL,
    lead_id bigint NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz,
    archived_by bigint,
    UNIQUE (lab_id, id),
    FOREIGN KEY (lab_id, archived_by) REFERENCES lab_member,
    CHECK ((archived_at IS NULL) = (archived_by IS NULL)),
    CHECK (archived_at >= created_at)
);
CREATE TABLE project_member (
    lab_id bigint NOT NULL,
    project_id bigint NOT NULL,
    employee_id bigint NOT NULL,
    active boolean NOT NULL DEFAULT true,
    PRIMARY KEY (project_id, employee_id),
    FOREIGN KEY (lab_id, project_id) REFERENCES project (lab_id, id),
    FOREIGN KEY (lab_id, employee_id) REFERENCES lab_member
);
-- 同一事务中先建项目，再加入负责人，提交时必须已有对应的项目成员。
ALTER TABLE project ADD FOREIGN KEY (id, lead_id)
    REFERENCES project_member (project_id, employee_id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE task (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL,
    project_id bigint NOT NULL,
    name nonblank NOT NULL,
    owner_id bigint NOT NULL,
    objective text,
    due_on date,
    completed_at timestamptz,
    completed_by bigint,
    completion_note nonblank,
    UNIQUE (lab_id, id),
    FOREIGN KEY (lab_id, project_id) REFERENCES project (lab_id, id),
    FOREIGN KEY (project_id, owner_id) REFERENCES project_member,
    FOREIGN KEY (lab_id, completed_by) REFERENCES lab_member,
    CHECK (num_nonnulls(completed_at, completed_by, completion_note) IN (0,3))
);

CREATE TABLE asset (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL REFERENCES laboratory,
    code nonblank NOT NULL,
    name nonblank NOT NULL,
    kind asset_kind NOT NULL,
    home_location nonblank NOT NULL,
    retired_at timestamptz,
    retired_by bigint,
    retirement_reason nonblank,
    UNIQUE (lab_id, code),
    UNIQUE (lab_id, id),
    UNIQUE (id, kind),
    FOREIGN KEY (lab_id, retired_by) REFERENCES lab_member,
    CHECK (num_nonnulls(retired_at, retired_by, retirement_reason) IN (0,3))
);
CREATE TABLE server_spec (
    asset_id bigint PRIMARY KEY,
    kind asset_kind GENERATED ALWAYS AS ('server'::asset_kind) STORED,
    cpu_model nonblank NOT NULL,
    cpu_cores integer NOT NULL CHECK (cpu_cores > 0),
    memory_gb integer NOT NULL CHECK (memory_gb > 0),
    gpu_model nonblank,
    gpu_count integer NOT NULL DEFAULT 0 CHECK (gpu_count >= 0),
    disk_config text,
    management_address nonblank,
    FOREIGN KEY (asset_id, kind) REFERENCES asset (id, kind),
    CHECK ((gpu_count = 0) = (gpu_model IS NULL))
);
CREATE TABLE equipment_spec (
    asset_id bigint PRIMARY KEY,
    kind asset_kind GENERATED ALWAYS AS ('equipment'::asset_kind) STORED,
    category nonblank NOT NULL,
    model nonblank NOT NULL,
    serial_no nonblank,
    stored_at nonblank NOT NULL,
    FOREIGN KEY (asset_id, kind) REFERENCES asset (id, kind)
);
-- 行号只在本档案内标识一项，可区分同名但规格不同的配件。
CREATE TABLE equipment_accessory (
    asset_id bigint NOT NULL REFERENCES equipment_spec (asset_id),
    line_no integer NOT NULL CHECK (line_no > 0),
    name nonblank NOT NULL,
    quantity integer NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (asset_id, line_no)
);

-- 办理时的展示字段与稳定外键并存。快照允许添加交接需要的字段。
CREATE DOMAIN handover_snapshot AS jsonb CHECK (
    jsonb_typeof(VALUE) = 'object' AND
    VALUE ?& ARRAY['project_name','task_name','asset_code','asset_name','user_name'] AND
    nullif(btrim(VALUE->>'project_name'),'') IS NOT NULL AND
    nullif(btrim(VALUE->>'task_name'),'') IS NOT NULL AND
    nullif(btrim(VALUE->>'asset_code'),'') IS NOT NULL AND
    nullif(btrim(VALUE->>'asset_name'),'') IS NOT NULL AND
    nullif(btrim(VALUE->>'user_name'),'') IS NOT NULL
);
CREATE TABLE resource_request (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL,
    task_id bigint NOT NULL,
    asset_id bigint NOT NULL,
    applicant_id bigint NOT NULL,
    purpose nonblank NOT NULL,
    due_on date NOT NULL,
    snapshot handover_snapshot NOT NULL,
    submitted_at timestamptz NOT NULL DEFAULT now(),
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','approved','rejected','withdrawn','invalid')),
    decided_at timestamptz,
    decided_by bigint,
    decision_reason nonblank,
    UNIQUE (id, lab_id, task_id, asset_id, applicant_id),
    FOREIGN KEY (lab_id, task_id) REFERENCES task (lab_id, id),
    FOREIGN KEY (lab_id, asset_id) REFERENCES asset (lab_id, id),
    FOREIGN KEY (lab_id, applicant_id) REFERENCES lab_member,
    FOREIGN KEY (lab_id, decided_by) REFERENCES lab_member,
    CHECK ((status = 'pending' AND decided_at IS NULL AND decided_by IS NULL AND decision_reason IS NULL)
        OR (status <> 'pending' AND decided_at IS NOT NULL AND decided_by IS NOT NULL)),
    CHECK (status NOT IN ('rejected','invalid') OR decision_reason IS NOT NULL),
    CHECK (decided_at >= submitted_at)
);
CREATE UNIQUE INDEX request_one_pending ON resource_request (task_id, applicant_id, asset_id)
    WHERE status = 'pending';
CREATE TABLE resource_use (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id bigint NOT NULL UNIQUE,
    lab_id bigint NOT NULL,
    task_id bigint NOT NULL,
    asset_id bigint NOT NULL,
    kind asset_kind NOT NULL,
    user_id bigint NOT NULL,
    snapshot handover_snapshot NOT NULL,
    issued_at timestamptz NOT NULL DEFAULT now(),
    issued_by bigint NOT NULL,
    issue_condition nonblank,
    return_requested_at timestamptz,
    released_at timestamptz,
    released_by bigint,
    release_result text CHECK (release_result IN ('normal','fault')),
    release_note nonblank,
    stored_on_return nonblank,
    access_revoked boolean,
    UNIQUE (task_id, id),
    UNIQUE (asset_id, id),
    FOREIGN KEY (request_id, lab_id, task_id, asset_id, user_id)
        REFERENCES resource_request (id, lab_id, task_id, asset_id, applicant_id),
    FOREIGN KEY (asset_id, kind) REFERENCES asset (id, kind),
    FOREIGN KEY (lab_id, issued_by) REFERENCES lab_member,
    FOREIGN KEY (lab_id, released_by) REFERENCES lab_member,
    CHECK (num_nonnulls(released_at, released_by, release_result, release_note) IN (0,4)),
    CHECK (return_requested_at >= issued_at AND released_at >= issued_at AND released_at >= return_requested_at),
    CHECK (released_at IS NOT NULL OR num_nonnulls(stored_on_return, access_revoked) = 0),
    CHECK ((kind = 'equipment' AND issue_condition IS NOT NULL
            AND return_requested_at IS NULL AND access_revoked IS NULL
            AND (released_at IS NULL OR stored_on_return IS NOT NULL))
        OR (kind = 'server' AND stored_on_return IS NULL
            AND (released_at IS NULL OR access_revoked IS TRUE)))
);
CREATE UNIQUE INDEX use_one_open ON resource_use (asset_id) WHERE released_at IS NULL;

-- 借出时冻结实交行。接收时逐行一次填写，缺件数由 issued_qty - returned_qty 得出。
CREATE TABLE use_accessory (
    use_id bigint NOT NULL REFERENCES resource_use (id),
    line_no integer NOT NULL CHECK (line_no > 0),
    name nonblank NOT NULL,
    issued_qty integer NOT NULL CHECK (issued_qty > 0),
    returned_qty integer CHECK (returned_qty BETWEEN 0 AND issued_qty),
    damaged_qty integer CHECK (damaged_qty BETWEEN 0 AND returned_qty),
    return_note nonblank,
    PRIMARY KEY (use_id, line_no),
    CHECK ((returned_qty IS NULL) = (damaged_qty IS NULL)),
    CHECK (returned_qty IS NOT NULL OR return_note IS NULL)
);

CREATE TABLE maintenance (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL,
    asset_id bigint NOT NULL,
    source_use_id bigint UNIQUE,
    fault nonblank NOT NULL,
    public_summary nonblank NOT NULL,
    opened_at timestamptz NOT NULL DEFAULT now(),
    handler_id bigint NOT NULL,
    closed_at timestamptz,
    closed_by bigint,
    outcome text CHECK (outcome IN ('repaired','retired')),
    resolution nonblank,
    FOREIGN KEY (lab_id, asset_id) REFERENCES asset (lab_id, id),
    FOREIGN KEY (asset_id, source_use_id) REFERENCES resource_use (asset_id, id),
    FOREIGN KEY (lab_id, handler_id) REFERENCES lab_member,
    FOREIGN KEY (lab_id, closed_by) REFERENCES lab_member,
    CHECK (num_nonnulls(closed_at, closed_by, outcome, resolution) IN (0,4)),
    CHECK (closed_at >= opened_at)
);
CREATE UNIQUE INDEX maintenance_one_open ON maintenance (asset_id) WHERE closed_at IS NULL;

CREATE TABLE experiment_record (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL,
    task_id bigint NOT NULL,
    author_id bigint NOT NULL,
    author_name nonblank NOT NULL,
    experiment_on date NOT NULL,
    title nonblank NOT NULL,
    result_summary nonblank NOT NULL,
    source_location text,
    submitted_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (task_id, id),
    UNIQUE (id, author_id),
    FOREIGN KEY (lab_id, task_id) REFERENCES task (lab_id, id),
    FOREIGN KEY (lab_id, author_id) REFERENCES lab_member
);
CREATE TABLE record_use (
    task_id bigint NOT NULL,
    record_id bigint NOT NULL,
    use_id bigint NOT NULL,
    PRIMARY KEY (record_id, use_id),
    FOREIGN KEY (task_id, record_id) REFERENCES experiment_record (task_id, id),
    FOREIGN KEY (task_id, use_id) REFERENCES resource_use (task_id, id)
);
CREATE TABLE record_addendum (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    record_id bigint NOT NULL,
    author_id bigint NOT NULL,
    body nonblank NOT NULL,
    added_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (record_id, author_id) REFERENCES experiment_record (id, author_id)
);

CREATE VIEW asset_status AS
SELECT a.id, a.lab_id, a.kind, a.code, a.name, a.home_location,
       CASE WHEN a.retired_at IS NOT NULL THEN 'retired'
            WHEN m.id IS NOT NULL THEN 'maintenance'
            WHEN u.id IS NOT NULL THEN 'in_use' ELSE 'available' END AS status,
       m.public_summary
FROM asset a
LEFT JOIN resource_use u ON u.asset_id = a.id AND u.released_at IS NULL
LEFT JOIN maintenance m ON m.asset_id = a.id AND m.closed_at IS NULL;

CREATE INDEX task_by_owner ON task (lab_id, owner_id, id) WHERE completed_at IS NULL;
CREATE INDEX task_by_project ON task (project_id, id);
CREATE INDEX request_queue ON resource_request (lab_id, submitted_at, id) WHERE status = 'pending';
CREATE INDEX request_pending_asset ON resource_request (asset_id) WHERE status = 'pending';
CREATE INDEX request_by_user ON resource_request (lab_id, applicant_id, id DESC);
CREATE INDEX request_by_due ON resource_request (lab_id, due_on, id);
CREATE INDEX use_by_task ON resource_use (task_id, issued_at DESC, id DESC);
CREATE INDEX use_by_asset_time ON resource_use (asset_id, issued_at DESC, id DESC);
CREATE INDEX maintenance_by_asset_time ON maintenance (asset_id, opened_at DESC, id DESC);
CREATE INDEX use_open_user ON resource_use (lab_id, user_id, id) WHERE released_at IS NULL;
CREATE INDEX record_by_task ON experiment_record (task_id, experiment_on DESC, id DESC);

CREATE TABLE meter_point (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL REFERENCES laboratory,
    code nonblank NOT NULL,
    location nonblank NOT NULL,
    coverage nonblank NOT NULL,
    UNIQUE (lab_id, code),
    UNIQUE (lab_id, id)
);
CREATE TABLE asset_meter_point (
    lab_id bigint NOT NULL,
    asset_id bigint NOT NULL,
    point_id bigint NOT NULL,
    PRIMARY KEY (asset_id, point_id),
    FOREIGN KEY (lab_id, asset_id) REFERENCES asset (lab_id, id),
    FOREIGN KEY (lab_id, point_id) REFERENCES meter_point (lab_id, id)
);
-- starts_at 到本点下一表段的 starts_at。交接两侧的读数分别属于各自表段。
CREATE TABLE meter_segment (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    point_id bigint NOT NULL REFERENCES meter_point,
    starts_at timestamptz NOT NULL,
    meter_no nonblank NOT NULL,
    multiplier meter_factor NOT NULL,
    change_reason nonblank NOT NULL,
    UNIQUE (point_id, starts_at),
    UNIQUE (point_id, id)
);
-- 批次、换表边界先占位，未抄与实抄零通过有无有效版本区分。
CREATE TABLE meter_reading (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    point_id bigint NOT NULL,
    segment_id bigint NOT NULL,
    batch_month month_key,
    edge text CHECK (edge IN ('start','stop')),
    FOREIGN KEY (point_id, segment_id) REFERENCES meter_segment (point_id, id),
    UNIQUE (point_id, batch_month),
    UNIQUE (segment_id, edge),
    UNIQUE (segment_id, id),
    CHECK (batch_month IS NOT NULL OR edge IS NOT NULL)
);
CREATE TABLE reading_version (
    reading_id bigint NOT NULL REFERENCES meter_reading,
    version integer NOT NULL CHECK (version > 0),
    collected_at timestamptz NOT NULL,
    value_kwh meter_value NOT NULL,
    entered_by bigint NOT NULL REFERENCES employee,
    entered_at timestamptz NOT NULL DEFAULT now(),
    evidence_no nonblank,
    correction_reason nonblank,
    PRIMARY KEY (reading_id, version),
    CHECK (version = 1 OR correction_reason IS NOT NULL)
);
CREATE VIEW current_reading AS
SELECT DISTINCT ON (reading_id) * FROM reading_version ORDER BY reading_id, version DESC;

-- 在同一表段按“起数、各批次、止数”的业务顺序核对，补录中间批次也检查后方。
CREATE FUNCTION check_reading_version() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
DECLARE
    slot meter_reading%ROWTYPE;
    lab bigint;
    starts timestamptz;
    stops timestamptz;
    prior_version integer;
    slot_order date;
BEGIN
    SELECT * INTO STRICT slot FROM meter_reading WHERE id = NEW.reading_id;
    SELECT lab_id INTO lab FROM meter_point WHERE id = slot.point_id;
    PERFORM 1 FROM laboratory WHERE id = lab FOR UPDATE;
    IF NOT EXISTS (SELECT 1 FROM lab_member m JOIN lab_role r USING (lab_id, employee_id)
        WHERE m.lab_id = lab AND m.employee_id = NEW.entered_by AND m.active AND r.role_code = 'energy_admin') THEN
        RAISE EXCEPTION '需要本实验室能源管理权限' USING ERRCODE = '42501';
    END IF;
    SELECT coalesce(max(version),0) INTO prior_version FROM reading_version WHERE reading_id = slot.id;
    IF NEW.version <> prior_version + 1 THEN
        RAISE EXCEPTION '读数已更新，请核对当前版本' USING ERRCODE = '23514';
    END IF;
    SELECT starts_at INTO starts FROM meter_segment WHERE id = slot.segment_id;
    SELECT min(starts_at) INTO stops FROM meter_segment WHERE point_id = slot.point_id AND starts_at > starts;
    IF NEW.collected_at < starts OR NEW.collected_at > stops
       OR (slot.edge = 'start' AND NEW.collected_at <> starts)
       OR (slot.edge = 'stop' AND NEW.collected_at IS DISTINCT FROM stops) THEN
        RAISE EXCEPTION '采集时间与表段交接时间不符' USING ERRCODE = '23514';
    END IF;
    slot_order := CASE slot.edge WHEN 'start' THEN '-infinity'::date
                                  WHEN 'stop' THEN 'infinity'::date ELSE slot.batch_month END;
    IF EXISTS (
        SELECT 1 FROM meter_reading r
        CROSS JOIN LATERAL (
            SELECT collected_at, value_kwh FROM reading_version
            WHERE reading_id = r.id ORDER BY version DESC LIMIT 1
        ) v
        CROSS JOIN LATERAL (SELECT CASE r.edge WHEN 'start' THEN '-infinity'::date
                             WHEN 'stop' THEN 'infinity'::date ELSE r.batch_month END AS pos) ord
        WHERE r.segment_id = slot.segment_id AND r.id <> slot.id
          AND ((ord.pos < slot_order AND (v.collected_at >= NEW.collected_at OR v.value_kwh > NEW.value_kwh))
            OR (ord.pos > slot_order AND (v.collected_at <= NEW.collected_at OR v.value_kwh < NEW.value_kwh)))
    ) THEN
        RAISE EXCEPTION '采集时间或累计值与同表段相邻读数矛盾' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER valid_reading BEFORE INSERT ON reading_version
    FOR EACH ROW EXECUTE FUNCTION check_reading_version();

CREATE TABLE energy_period (
    lab_id bigint NOT NULL REFERENCES laboratory,
    month month_key NOT NULL,
    coverage nonblank NOT NULL,
    input_revision bigint NOT NULL DEFAULT 1 CHECK (input_revision > 0),
    PRIMARY KEY (lab_id, month)
);
CREATE TABLE period_point (
    lab_id bigint NOT NULL,
    month month_key NOT NULL,
    point_id bigint NOT NULL,
    parent_point_id bigint,
    point_code nonblank NOT NULL,
    location nonblank NOT NULL,
    coverage nonblank NOT NULL,
    allocation text NOT NULL CHECK (allocation IN ('project','shared','reference')),
    project_id bigint,
    PRIMARY KEY (lab_id, month, point_id),
    FOREIGN KEY (lab_id, month) REFERENCES energy_period,
    FOREIGN KEY (lab_id, point_id) REFERENCES meter_point (lab_id, id),
    FOREIGN KEY (lab_id, month, parent_point_id) REFERENCES period_point DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY (lab_id, project_id) REFERENCES project (lab_id, id),
    CHECK ((allocation = 'project') = (project_id IS NOT NULL)),
    CHECK (parent_point_id <> point_id)
);
CREATE TABLE period_segment (
    lab_id bigint NOT NULL,
    month month_key NOT NULL,
    point_id bigint NOT NULL,
    segment_id bigint NOT NULL,
    meter_no nonblank NOT NULL,
    multiplier meter_factor NOT NULL,
    start_reading_id bigint,
    end_reading_id bigint,
    PRIMARY KEY (lab_id, month, point_id, segment_id),
    FOREIGN KEY (lab_id, month, point_id) REFERENCES period_point,
    FOREIGN KEY (point_id, segment_id) REFERENCES meter_segment (point_id, id),
    FOREIGN KEY (segment_id, start_reading_id) REFERENCES meter_reading (segment_id, id),
    FOREIGN KEY (segment_id, end_reading_id) REFERENCES meter_reading (segment_id, id)
);
CREATE INDEX period_by_start_reading ON period_segment (start_reading_id);
CREATE INDEX period_by_end_reading ON period_segment (end_reading_id);
CREATE TABLE meter_issue (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL,
    month month_key NOT NULL,
    point_id bigint NOT NULL,
    category nonblank NOT NULL,
    details nonblank NOT NULL,
    attempted_input jsonb NOT NULL CHECK (jsonb_typeof(attempted_input) = 'object'),
    opened_at timestamptz NOT NULL DEFAULT now(),
    opened_by bigint NOT NULL,
    closed_at timestamptz,
    closed_by bigint,
    conclusion nonblank,
    FOREIGN KEY (lab_id, month, point_id) REFERENCES period_point,
    FOREIGN KEY (lab_id, opened_by) REFERENCES lab_member,
    FOREIGN KEY (lab_id, closed_by) REFERENCES lab_member,
    CHECK (num_nonnulls(closed_at, closed_by, conclusion) IN (0,3)),
    CHECK (closed_at >= opened_at)
);
CREATE INDEX issue_open_point ON meter_issue (lab_id, month, point_id) WHERE closed_at IS NULL;

-- 保存后按最终配置检查整条祖先链，可一次调整同一期的多个点。
CREATE FUNCTION check_point_tree() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
DECLARE bad_point bigint;
BEGIN
    WITH RECURSIVE tree AS (
        SELECT point_id AS origin, parent_point_id AS parent, ARRAY[point_id] AS path,
               allocation <> 'reference' AS counted, false AS conflict
        FROM period_point WHERE lab_id = NEW.lab_id AND month = NEW.month
        UNION ALL
        SELECT t.origin, p.parent_point_id, t.path || p.point_id, t.counted,
               p.point_id = ANY(t.path) OR (t.counted AND p.allocation <> 'reference')
        FROM tree t JOIN period_point p ON p.point_id = t.parent
        WHERE p.lab_id = NEW.lab_id AND p.month = NEW.month AND NOT t.conflict
    )
    SELECT origin INTO bad_point FROM tree WHERE conflict LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION '点位 % 的祖先链有环或存在重复汇总', bad_point USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER point_tree_valid AFTER INSERT OR UPDATE ON period_point
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_point_tree();

-- 期内变更与共用读数更正在同一事务作废旧预览。写服务先锁所属 laboratory 行。
CREATE FUNCTION bump_period_input() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
BEGIN
    IF TG_OP IN ('UPDATE','DELETE') THEN
        UPDATE energy_period SET input_revision = input_revision + 1
        WHERE lab_id = OLD.lab_id AND month = OLD.month;
    END IF;
    IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND (OLD.lab_id, OLD.month) <> (NEW.lab_id, NEW.month)) THEN
        UPDATE energy_period SET input_revision = input_revision + 1
        WHERE lab_id = NEW.lab_id AND month = NEW.month;
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER point_changed AFTER INSERT OR UPDATE OR DELETE ON period_point
    FOR EACH ROW EXECUTE FUNCTION bump_period_input();
CREATE TRIGGER segment_changed AFTER INSERT OR UPDATE OR DELETE ON period_segment
    FOR EACH ROW EXECUTE FUNCTION bump_period_input();
CREATE TRIGGER issue_changed AFTER INSERT OR UPDATE OR DELETE ON meter_issue
    FOR EACH ROW EXECUTE FUNCTION bump_period_input();
CREATE FUNCTION bump_reading_periods() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
BEGIN
    UPDATE energy_period ep SET input_revision = input_revision + 1
    WHERE EXISTS (SELECT 1 FROM period_segment s
        WHERE s.lab_id = ep.lab_id AND s.month = ep.month
          AND (s.start_reading_id = NEW.reading_id OR s.end_reading_id = NEW.reading_id));
    RETURN NULL;
END $$;
CREATE TRIGGER reading_changed AFTER INSERT ON reading_version
    FOR EACH ROW EXECUTE FUNCTION bump_reading_periods();
CREATE FUNCTION bump_coverage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.input_revision := OLD.input_revision + 1;
    RETURN NEW;
END $$;
CREATE TRIGGER coverage_changed BEFORE UPDATE OF coverage ON energy_period
    FOR EACH ROW WHEN (OLD.coverage IS DISTINCT FROM NEW.coverage) EXECUTE FUNCTION bump_coverage();

-- 用相邻两批所在的表段独立推导应有清单，可发现换表时整段漏建。
CREATE VIEW expected_period_segment AS
SELECT p.lab_id, p.month, p.point_id, s.id AS segment_id, s.starts_at,
       (SELECT min(n.starts_at) FROM meter_segment n
        WHERE n.point_id = s.point_id AND n.starts_at > s.starts_at) AS next_change_at,
       CASE WHEN s.id = first_batch.segment_id THEN first_batch.id END AS first_batch_id,
       CASE WHEN s.id = last_batch.segment_id THEN last_batch.id END AS last_batch_id
FROM period_point p
JOIN meter_reading first_batch ON first_batch.point_id = p.point_id
    AND first_batch.batch_month = (p.month - interval '1 month')::date
JOIN meter_reading last_batch ON last_batch.point_id = p.point_id AND last_batch.batch_month = p.month
JOIN meter_segment first_seg ON first_seg.id = first_batch.segment_id
JOIN meter_segment last_seg ON last_seg.id = last_batch.segment_id
JOIN meter_segment s ON s.point_id = p.point_id AND s.starts_at BETWEEN first_seg.starts_at AND last_seg.starts_at;

CREATE FUNCTION bump_new_segment_periods() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
BEGIN
    UPDATE energy_period e SET input_revision = input_revision + 1
    WHERE EXISTS (SELECT 1 FROM expected_period_segment x
                  WHERE x.lab_id = e.lab_id AND x.month = e.month AND x.segment_id = NEW.id);
    RETURN NULL;
END $$;
CREATE TRIGGER segment_registered AFTER INSERT ON meter_segment
    FOR EACH ROW EXECUTE FUNCTION bump_new_segment_periods();

CREATE VIEW segment_preview AS
SELECT s.*, a.version AS start_version, b.version AS end_version,
       CASE WHEN x.segment_id IS NOT NULL AND b.value_kwh >= a.value_kwh
            AND (b.collected_at > a.collected_at OR
                 (s.start_reading_id = s.end_reading_id AND ra.edge IS NOT NULL))
            AND a.collected_at >= x.starts_at AND (x.next_change_at IS NULL OR b.collected_at <= x.next_change_at)
            AND (CASE WHEN x.first_batch_id IS NOT NULL THEN s.start_reading_id = x.first_batch_id
                 ELSE ra.edge = 'start' AND a.collected_at = x.starts_at END)
            AND (CASE WHEN x.last_batch_id IS NOT NULL THEN s.end_reading_id = x.last_batch_id
                 ELSE rb.edge = 'stop' AND b.collected_at = x.next_change_at END)
            THEN (b.value_kwh - a.value_kwh) * s.multiplier END AS kwh
FROM period_segment s
LEFT JOIN expected_period_segment x USING (lab_id, month, point_id, segment_id)
LEFT JOIN meter_reading ra ON ra.id = s.start_reading_id
LEFT JOIN meter_reading rb ON rb.id = s.end_reading_id
-- 单期预览已知各端点 ID，分别沿版本主键倒读一行；缺抄端点保留为空。
LEFT JOIN LATERAL (
    SELECT version, collected_at, value_kwh FROM reading_version
    WHERE reading_id = s.start_reading_id ORDER BY version DESC LIMIT 1
) a ON true
LEFT JOIN LATERAL (
    SELECT version, collected_at, value_kwh FROM reading_version
    WHERE reading_id = s.end_reading_id ORDER BY version DESC LIMIT 1
) b ON true;

CREATE VIEW point_preview AS
SELECT p.*, CASE WHEN d.segments > 0 AND d.segments = d.ready
       AND d.segments = (SELECT count(*) FROM expected_period_segment x
         WHERE (x.lab_id, x.month, x.point_id) = (p.lab_id, p.month, p.point_id))
       AND NOT EXISTS
           (SELECT 1 FROM meter_issue i WHERE (i.lab_id, i.month, i.point_id) =
             (p.lab_id, p.month, p.point_id) AND i.closed_at IS NULL)
       THEN d.kwh END AS kwh
FROM period_point p
LEFT JOIN (SELECT lab_id, month, point_id, count(*) AS segments, count(kwh) AS ready, sum(kwh) AS kwh
           FROM segment_preview GROUP BY lab_id, month, point_id) d USING (lab_id, month, point_id);

CREATE VIEW period_preview AS
SELECT e.lab_id, e.month, e.coverage, e.input_revision,
       count(p.point_id) FILTER (WHERE p.allocation <> 'reference') AS required_points,
       count(p.kwh) FILTER (WHERE p.allocation <> 'reference') AS ready_points,
       sum(p.kwh) FILTER (WHERE p.allocation <> 'reference') AS provisional_kwh,
       count(p.point_id) FILTER (WHERE p.allocation = 'reference' AND p.kwh IS NULL) AS missing_reference
FROM energy_period e LEFT JOIN point_preview p USING (lab_id, month)
GROUP BY e.lab_id, e.month;

CREATE TABLE energy_report (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL,
    month month_key NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    input_revision bigint NOT NULL CHECK (input_revision > 0),
    coverage nonblank NOT NULL,
    total_kwh energy_kwh NOT NULL,
    published_at timestamptz NOT NULL DEFAULT now(),
    published_by bigint NOT NULL,
    revision_reason nonblank,
    FOREIGN KEY (lab_id, month) REFERENCES energy_period,
    FOREIGN KEY (lab_id, published_by) REFERENCES lab_member,
    UNIQUE (lab_id, month, version),
    UNIQUE (lab_id, month, input_revision),
    UNIQUE (lab_id, id),
    CHECK (version = 1 OR revision_reason IS NOT NULL)
);
CREATE TABLE report_point (
    lab_id bigint NOT NULL,
    report_id bigint NOT NULL,
    point_id bigint NOT NULL,
    parent_point_id bigint,
    point_code nonblank NOT NULL,
    location nonblank NOT NULL,
    coverage nonblank NOT NULL,
    allocation text NOT NULL CHECK (allocation IN ('project','shared','reference')),
    project_id bigint,
    project_name nonblank,
    kwh energy_kwh,
    PRIMARY KEY (report_id, point_id),
    FOREIGN KEY (lab_id, report_id) REFERENCES energy_report (lab_id, id),
    FOREIGN KEY (lab_id, point_id) REFERENCES meter_point (lab_id, id),
    FOREIGN KEY (report_id, parent_point_id) REFERENCES report_point DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY (lab_id, project_id) REFERENCES project (lab_id, id),
    CHECK ((allocation = 'project') = (project_id IS NOT NULL)),
    CHECK ((project_id IS NULL) = (project_name IS NULL)),
    CHECK (allocation = 'reference' OR kwh IS NOT NULL)
);
CREATE TABLE report_segment (
    report_id bigint NOT NULL,
    point_id bigint NOT NULL,
    segment_id bigint NOT NULL,
    meter_no nonblank NOT NULL,
    multiplier meter_factor NOT NULL,
    start_reading_id bigint,
    start_version integer,
    end_reading_id bigint,
    end_version integer,
    kwh energy_kwh,
    PRIMARY KEY (report_id, point_id, segment_id),
    FOREIGN KEY (report_id, point_id) REFERENCES report_point,
    FOREIGN KEY (point_id, segment_id) REFERENCES meter_segment (point_id, id),
    FOREIGN KEY (segment_id, start_reading_id) REFERENCES meter_reading (segment_id, id),
    FOREIGN KEY (segment_id, end_reading_id) REFERENCES meter_reading (segment_id, id),
    FOREIGN KEY (start_reading_id, start_version) REFERENCES reading_version,
    FOREIGN KEY (end_reading_id, end_version) REFERENCES reading_version,
    CHECK (start_version IS NULL OR start_reading_id IS NOT NULL),
    CHECK (end_version IS NULL OR end_reading_id IS NOT NULL),
    CHECK (kwh IS NULL OR (start_version IS NOT NULL AND end_version IS NOT NULL))
);

CREATE VIEW latest_report AS
SELECT DISTINCT ON (r.lab_id, r.month) r.*, (r.input_revision <> e.input_revision) AS needs_revision
FROM energy_report r JOIN energy_period e USING (lab_id, month)
ORDER BY r.lab_id, r.month, r.version DESC;
CREATE INDEX report_project_points ON report_point (project_id, report_id) WHERE allocation = 'project';

-- 由写服务在包含幂等回执和审计事件的事务内调用，actor 来自已验证的会话。
CREATE FUNCTION publish_energy_report(p_lab bigint, p_month date, p_revision bigint,
    p_actor bigint, p_reason text DEFAULT NULL) RETURNS bigint LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
DECLARE
    preview period_preview%ROWTYPE;
    report_id_new bigint;
    next_version integer;
BEGIN
    PERFORM 1 FROM laboratory WHERE id = p_lab FOR UPDATE;
    IF NOT EXISTS (SELECT 1 FROM lab_role r JOIN lab_member m USING (lab_id, employee_id)
        WHERE r.lab_id = p_lab AND r.employee_id = p_actor AND r.role_code = 'energy_admin' AND m.active) THEN
        RAISE EXCEPTION '需要本实验室能源管理权限' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO STRICT preview FROM period_preview WHERE lab_id = p_lab AND month = p_month;
    IF preview.input_revision IS DISTINCT FROM p_revision THEN
        RAISE EXCEPTION '预览后数据已变动，请重新核对' USING ERRCODE = 'P0001';
    END IF;
    SELECT id INTO report_id_new FROM energy_report
    WHERE lab_id = p_lab AND month = p_month AND input_revision = p_revision;
    IF FOUND THEN RETURN report_id_new; END IF;
    IF preview.required_points = 0 OR preview.ready_points <> preview.required_points THEN
        RAISE EXCEPTION '汇总点已齐 % / %，无法发布', preview.ready_points, preview.required_points;
    END IF;
    SELECT coalesce(max(version), 0) + 1 INTO next_version FROM energy_report
    WHERE lab_id = p_lab AND month = p_month;
    INSERT INTO energy_report (lab_id, month, version, input_revision, coverage, total_kwh, published_by, revision_reason)
    VALUES (p_lab, p_month, next_version, p_revision, preview.coverage, preview.provisional_kwh, p_actor, p_reason)
    RETURNING id INTO report_id_new;
    INSERT INTO report_point (lab_id, report_id, point_id, parent_point_id, point_code, location, coverage,
                              allocation, project_id, project_name, kwh)
    SELECT p_lab, report_id_new, p.point_id, p.parent_point_id, p.point_code, p.location, p.coverage,
           p.allocation, p.project_id, j.name, p.kwh
    FROM point_preview p LEFT JOIN project j ON j.id = p.project_id
    WHERE p.lab_id = p_lab AND p.month = p_month;
    INSERT INTO report_segment (report_id, point_id, segment_id, meter_no, multiplier,
                                start_reading_id, start_version, end_reading_id, end_version, kwh)
    SELECT report_id_new, s.point_id, s.segment_id, s.meter_no, s.multiplier,
           s.start_reading_id, s.start_version, s.end_reading_id, s.end_version, s.kwh
    FROM segment_preview s WHERE s.lab_id = p_lab AND s.month = p_month;
    RETURN report_id_new;
END $$;

CREATE TABLE action_receipt (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lab_id bigint NOT NULL,
    actor_id bigint NOT NULL,
    operation nonblank NOT NULL,
    request_key uuid NOT NULL,
    payload_hash nonblank NOT NULL,
    result jsonb NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (lab_id, actor_id) REFERENCES lab_member,
    UNIQUE (lab_id, actor_id, operation, request_key)
);
CREATE TABLE audit_event (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    receipt_id bigint NOT NULL REFERENCES action_receipt,
    object_type nonblank NOT NULL,
    object_id bigint NOT NULL,
    action nonblank NOT NULL,
    result nonblank NOT NULL,
    reason nonblank,
    before_data jsonb,
    after_data jsonb,
    occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_by_object ON audit_event (object_type, object_id, occurred_at, id);
CREATE FUNCTION reject_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% 为只追加历史', TG_TABLE_NAME USING ERRCODE = '55000';
END $$;
CREATE TRIGGER asset_identity_fixed BEFORE UPDATE OF lab_id, code, kind ON asset
    FOR EACH ROW WHEN ((OLD.lab_id, OLD.code, OLD.kind) IS DISTINCT FROM (NEW.lab_id, NEW.code, NEW.kind))
    EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER asset_retain BEFORE DELETE ON asset FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER retirement_final BEFORE UPDATE ON asset FOR EACH ROW WHEN (OLD.retired_at IS NOT NULL)
    EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER task_project_fixed BEFORE UPDATE OF lab_id, project_id ON task
    FOR EACH ROW WHEN ((OLD.lab_id, OLD.project_id) IS DISTINCT FROM (NEW.lab_id, NEW.project_id))
    EXECUTE FUNCTION reject_history_change();

-- 已提交的申请条件和已交付的事实保留原值，现场经办只填写相应的下一阶段。
CREATE TRIGGER request_facts_fixed BEFORE UPDATE ON resource_request FOR EACH ROW
    WHEN (OLD.status <> 'pending' OR
          (OLD.id, OLD.lab_id, OLD.task_id, OLD.asset_id, OLD.applicant_id, OLD.purpose, OLD.due_on, OLD.snapshot, OLD.submitted_at)
          IS DISTINCT FROM
          (NEW.id, NEW.lab_id, NEW.task_id, NEW.asset_id, NEW.applicant_id, NEW.purpose, NEW.due_on, NEW.snapshot, NEW.submitted_at))
    EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER issue_facts_fixed BEFORE UPDATE ON resource_use FOR EACH ROW
    WHEN (OLD.released_at IS NOT NULL OR
          (OLD.return_requested_at IS NOT NULL AND OLD.return_requested_at IS DISTINCT FROM NEW.return_requested_at) OR
          (OLD.id, OLD.request_id, OLD.lab_id, OLD.task_id, OLD.asset_id, OLD.kind, OLD.user_id,
           OLD.snapshot, OLD.issued_at, OLD.issued_by, OLD.issue_condition) IS DISTINCT FROM
          (NEW.id, NEW.request_id, NEW.lab_id, NEW.task_id, NEW.asset_id, NEW.kind, NEW.user_id,
           NEW.snapshot, NEW.issued_at, NEW.issued_by, NEW.issue_condition))
    EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER maintenance_origin_fixed BEFORE UPDATE ON maintenance FOR EACH ROW
    WHEN (OLD.closed_at IS NOT NULL OR
          (OLD.id, OLD.lab_id, OLD.asset_id, OLD.source_use_id, OLD.opened_at) IS DISTINCT FROM
          (NEW.id, NEW.lab_id, NEW.asset_id, NEW.source_use_id, NEW.opened_at))
    EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER request_retained BEFORE DELETE ON resource_request FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER use_retained BEFORE DELETE ON resource_use FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER maintenance_retained BEFORE DELETE ON maintenance FOR EACH ROW EXECUTE FUNCTION reject_history_change();

-- 批准与使用单一同提交。约束读取最终行，允许在同一事务依次完成交接和批准。
CREATE FUNCTION check_request_delivery() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
DECLARE target_request bigint;
BEGIN
    IF TG_TABLE_NAME = 'resource_use' THEN target_request := NEW.request_id;
    ELSE target_request := NEW.id;
    END IF;
    IF EXISTS (SELECT 1 FROM resource_request q WHERE q.id = target_request
        AND (q.status = 'approved') <> EXISTS (SELECT 1 FROM resource_use u WHERE u.request_id = q.id)) THEN
        RAISE EXCEPTION '申请 % 的批准状态与实际交付不一致', target_request USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER request_delivery AFTER INSERT OR UPDATE OF status ON resource_request
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_request_delivery();
CREATE CONSTRAINT TRIGGER use_delivery AFTER INSERT ON resource_use
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_request_delivery();

-- 待办关闭后无法追加交出行。接收仅填写原行；标准配件之后增删不影响已发生的交接。
CREATE FUNCTION guard_accessory_issue() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
BEGIN
    IF NEW.returned_qty IS NOT NULL OR NOT EXISTS (
        SELECT 1 FROM resource_use u JOIN resource_request q ON q.id = u.request_id
        WHERE u.id = NEW.use_id AND u.kind = 'equipment' AND u.released_at IS NULL AND q.status = 'pending'
    ) THEN
        RAISE EXCEPTION '配件须在设备现场借出时登记，并在归还时逐行验收' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER accessory_at_issue BEFORE INSERT ON use_accessory
    FOR EACH ROW EXECUTE FUNCTION guard_accessory_issue();
CREATE TRIGGER accessory_issue_fixed BEFORE UPDATE ON use_accessory FOR EACH ROW
    WHEN (OLD.returned_qty IS NOT NULL OR
          (OLD.use_id, OLD.line_no, OLD.name, OLD.issued_qty) IS DISTINCT FROM
          (NEW.use_id, NEW.line_no, NEW.name, NEW.issued_qty))
    EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER accessory_retained BEFORE DELETE ON use_accessory FOR EACH ROW EXECUTE FUNCTION reject_history_change();

-- 一个事务可先记接收明细或先结单，提交时按最终交接结果逐项核对。
CREATE FUNCTION check_return_handover() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
DECLARE
    target_use bigint;
    loan resource_use%ROWTYPE;
BEGIN
    IF TG_TABLE_NAME = 'use_accessory' THEN
        IF EXISTS (SELECT 1 FROM resource_use WHERE id = NEW.use_id AND released_at IS NULL) THEN
            RAISE EXCEPTION '配件验收须与使用单归还同时提交' USING ERRCODE = '23514';
        END IF;
        RETURN NULL;
    ELSIF TG_TABLE_NAME = 'maintenance' THEN target_use := NEW.source_use_id;
    ELSE target_use := NEW.id;
    END IF;
    SELECT * INTO STRICT loan FROM resource_use WHERE id = target_use;
    IF (loan.release_result IS NOT DISTINCT FROM 'fault') <>
       EXISTS (SELECT 1 FROM maintenance WHERE source_use_id = target_use) THEN
        RAISE EXCEPTION '异常归还须关联一张维修单，请核对使用单 %', target_use USING ERRCODE = '23514';
    END IF;
    IF loan.released_at IS NOT NULL AND EXISTS (
        SELECT 1 FROM use_accessory WHERE use_id = target_use AND
            (returned_qty IS NULL OR (loan.release_result = 'normal' AND (returned_qty < issued_qty OR damaged_qty > 0)))
    ) THEN
        RAISE EXCEPTION '使用单 % 存在未验收、缺失或损坏的配件，请核对归还结果', target_use USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER use_return_valid AFTER INSERT OR UPDATE OF released_at ON resource_use
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_return_handover();
CREATE CONSTRAINT TRIGGER repair_source_valid AFTER INSERT ON maintenance
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.source_use_id IS NOT NULL)
    EXECUTE FUNCTION check_return_handover();
CREATE CONSTRAINT TRIGGER accessory_received AFTER UPDATE ON use_accessory
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.returned_qty IS NOT NULL)
    EXECUTE FUNCTION check_return_handover();

-- 同一实物的一行锁串行化占用、维修、退役的最终核对。NO KEY UPDATE 与外键的 KEY SHARE 兼容。
CREATE FUNCTION check_asset_availability() RETURNS trigger LANGUAGE plpgsql
SET search_path = lab_mgmt, pg_catalog AS $$
DECLARE
    target_asset bigint;
    retired boolean;
    in_use boolean;
    in_repair boolean;
BEGIN
    IF TG_TABLE_NAME = 'asset' THEN target_asset := NEW.id;
    ELSE target_asset := NEW.asset_id;
    END IF;
    SELECT retired_at IS NOT NULL INTO STRICT retired FROM asset WHERE id = target_asset FOR NO KEY UPDATE;
    SELECT EXISTS (SELECT 1 FROM resource_use WHERE asset_id = target_asset AND released_at IS NULL),
           EXISTS (SELECT 1 FROM maintenance WHERE asset_id = target_asset AND closed_at IS NULL)
        INTO in_use, in_repair;
    IF (in_use AND in_repair) OR (retired AND (in_use OR in_repair)) THEN
        RAISE EXCEPTION '资产 % 的使用、维修和退役状态冲突', target_asset USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER asset_retirement_valid AFTER UPDATE OF retired_at ON asset
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_asset_availability();
CREATE CONSTRAINT TRIGGER asset_use_valid AFTER INSERT OR UPDATE OF released_at ON resource_use
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_asset_availability();
CREATE CONSTRAINT TRIGGER asset_repair_valid AFTER INSERT OR UPDATE OF closed_at ON maintenance
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_asset_availability();

DO $$
DECLARE history_table text;
BEGIN
    FOREACH history_table IN ARRAY ARRAY['experiment_record','record_addendum','record_use',
        'reading_version','energy_report','report_point','report_segment','action_receipt','audit_event']
    LOOP
        EXECUTE format('CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON %I
            FOR EACH ROW EXECUTE FUNCTION reject_history_change()', history_table);
    END LOOP;
END $$;
COMMIT;
