-- =============================================================================
--  实践中心数据库表结构设计说明书 —— 严格实现（MySQL 8.0+）
--  来源：Z:\下载\数据库表结构设计说明书.docx
--  §4 共六张业务表：user / task_name / task_operation / college / data / enterprise
--  字段名、数据类型、约束均按文档 §4.1 ~ §4.6 逐条落地；
--  §5 功能点所需的登录、停用、重置密码、学院数据范围字段以“扩展”注释标明。
--  执行方式：node scripts/init.js（会先建库再建表，可重复执行）
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `__DB__`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `__DB__`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `data`;
DROP TABLE IF EXISTS `enterprise`;
DROP TABLE IF EXISTS `task_operation`;
DROP TABLE IF EXISTS `task_name`;
DROP TABLE IF EXISTS `college`;
DROP TABLE IF EXISTS `user`;

-- -----------------------------------------------------------------------------
-- §4.4 二级学院表（college）：维护二级学院基础信息，作为责任学院的引用来源
-- -----------------------------------------------------------------------------
CREATE TABLE `college` (
  `college_id`   INT          NOT NULL AUTO_INCREMENT COMMENT '二级学院ID（主键）',
  `college_name` VARCHAR(50)  NOT NULL                COMMENT '二级学院名称（非空）',
  PRIMARY KEY (`college_id`),
  UNIQUE KEY `uk_college_name` (`college_name`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
  COMMENT = '二级学院表（文档 §4.4）';

-- -----------------------------------------------------------------------------
-- §4.1 用户表（user）：存储系统用户及其权限信息
-- 文档字段：user_id / user_name / permission
-- 扩展字段（§5.2 用户管理：登录、停用账号、重置密码；§5.3 学院数据范围）：
--   password  —— 登录口令（bcrypt 哈希），文档未定义但登录必需
--   status    —— 1 启用 / 0 停用，支撑“停用用户账号”
--   college_id—— 二级学院账号归属学院，用于责任学院数据隔离
-- -----------------------------------------------------------------------------
CREATE TABLE `user` (
  `user_id`     INT          NOT NULL AUTO_INCREMENT COMMENT '用户ID（主键）',
  `user_name`   VARCHAR(50)  NOT NULL                COMMENT '名字（非空，登录名唯一）',
  `permission`  VARCHAR(20)  NOT NULL                COMMENT '权限（管理员／二级学院，非空）',
  `password`    VARCHAR(100) NOT NULL                COMMENT '【扩展】登录口令（bcrypt）',
  `status`      TINYINT      NOT NULL DEFAULT 1      COMMENT '【扩展】1 启用 / 0 停用',
  `college_id`  INT          NULL                    COMMENT '【扩展】所属二级学院（外键→college.college_id）',
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uk_user_name` (`user_name`),
  KEY `idx_user_college` (`college_id`),
  CONSTRAINT `fk_user_college` FOREIGN KEY (`college_id`) REFERENCES `college` (`college_id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
  COMMENT = '用户表（文档 §4.1）';

-- -----------------------------------------------------------------------------
-- §4.2 任务名称管理表（task_name）：维护任务名称与项目名称
-- 文档字段：task_id / task_name（项目名称在 §4.5 数据表中，本表严格仅两列）
-- -----------------------------------------------------------------------------
CREATE TABLE `task_name` (
  `task_id`   INT          NOT NULL AUTO_INCREMENT COMMENT '任务ID（主键）',
  `task_name` VARCHAR(100) NOT NULL                COMMENT '任务名称（非空）',
  PRIMARY KEY (`task_id`),
  UNIQUE KEY `uk_task_name` (`task_name`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
  COMMENT = '任务名称管理表（文档 §4.2）';

-- -----------------------------------------------------------------------------
-- §4.3 任务运营表（task_operation）：记录任务运营计划，通过 task_id 关联任务
-- -----------------------------------------------------------------------------
CREATE TABLE `task_operation` (
  `operation_id`   INT          NOT NULL AUTO_INCREMENT COMMENT '任务运营计划ID（主键）',
  `operation_name` VARCHAR(100) NOT NULL                COMMENT '任务运营计划名称（非空）',
  `task_id`        INT          NOT NULL                COMMENT '任务ID（外键→task_name.task_id）',
  PRIMARY KEY (`operation_id`),
  UNIQUE KEY `uk_operation_name` (`task_id`, `operation_name`),
  KEY `idx_operation_task` (`task_id`),
  CONSTRAINT `fk_operation_task` FOREIGN KEY (`task_id`) REFERENCES `task_name` (`task_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
  COMMENT = '任务运营表（文档 §4.3）';

-- -----------------------------------------------------------------------------
-- §4.6 企业表（enterprise）：记录企业信息，责任学院字段引用二级学院表
-- -----------------------------------------------------------------------------
CREATE TABLE `enterprise` (
  `enterprise_id`      INT          NOT NULL AUTO_INCREMENT COMMENT '企业ID（主键）',
  `name`               VARCHAR(100) NOT NULL                COMMENT '企业名称（非空）',
  `credit_code`        VARCHAR(20)  NULL                    COMMENT '统一社会信用代码',
  `business_license`   VARCHAR(100) NULL                    COMMENT '营业执照',
  `credit_report`      VARCHAR(100) NULL                    COMMENT '信用报告',
  `contact_person`     VARCHAR(50)  NULL                    COMMENT '企业联系人',
  `contact_phone`      VARCHAR(20)  NULL                    COMMENT '企业电话',
  `province`           VARCHAR(20)  NULL                    COMMENT '地址—省',
  `city`               VARCHAR(20)  NULL                    COMMENT '地址—市',
  `detail_address`     VARCHAR(200) NULL                    COMMENT '地址—详细地址',
  `responsible_college` INT         NOT NULL                COMMENT '责任学院（外键→college.college_id）',
  PRIMARY KEY (`enterprise_id`),
  KEY `idx_enterprise_college` (`responsible_college`),
  KEY `idx_enterprise_name` (`name`),
  CONSTRAINT `fk_enterprise_college` FOREIGN KEY (`responsible_college`) REFERENCES `college` (`college_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
  COMMENT = '企业表（文档 §4.6）';

-- -----------------------------------------------------------------------------
-- §4.5 数据表（data）：业务运营数据主表，记录各项任务的计划与完成指标
--   * operation_id 外键 → task_operation.operation_id
--   * enterprise_id 外键 → enterprise.enterprise_id
--   * responsible_college 逻辑引用 college.college_name（文档约定为 VARCHAR(50)）
--   * responsible_person 逻辑引用 user.user_name
--   * attachment 附件：只上传压缩包（zip），保存相对 backend/uploads 的文件名
-- -----------------------------------------------------------------------------
CREATE TABLE `data` (
  `data_id`            INT          NOT NULL AUTO_INCREMENT COMMENT '数据ID（主键）',
  `operation_id`       INT          NULL                    COMMENT '任务运营计划ID（外键→task_operation.operation_id）',
  `project_name`       VARCHAR(100) NULL                    COMMENT '项目名称',
  `enterprise_id`      INT          NULL                    COMMENT '企业ID（外键→enterprise.enterprise_id）',
  `responsible_college` VARCHAR(50) NULL                    COMMENT '责任学院（逻辑引用 college.college_name）',
  `responsible_person` VARCHAR(50)  NULL                    COMMENT '责任人（逻辑引用 user.user_name）',
  `plan_people`        INT          NULL                    COMMENT '计划人数',
  `plan_hours`         DECIMAL(6,1) NULL                    COMMENT '计划学时',
  `expected_income`    DECIMAL(12,2) NULL                   COMMENT '预期收入（元）',
  `completed_people`   INT          NULL                    COMMENT '已完成计划人数',
  `completed_hours`    DECIMAL(6,1) NULL                    COMMENT '已完成计划学时',
  `actual_income`      DECIMAL(12,2) NULL                   COMMENT '实际收入（元）',
  `start_time`         DATETIME     NULL                    COMMENT '起始时间',
  `end_time`           DATETIME     NULL                    COMMENT '结束时间',
  `oa_report_no`       VARCHAR(50)  NULL                    COMMENT 'OA报告号',
  `attachment`         VARCHAR(255) NULL                    COMMENT '附件（只上传压缩包）',
  `remark`             VARCHAR(255) NULL                    COMMENT '备注',
  PRIMARY KEY (`data_id`),
  KEY `idx_data_operation` (`operation_id`),
  KEY `idx_data_enterprise` (`enterprise_id`),
  KEY `idx_data_college` (`responsible_college`),
  KEY `idx_data_person` (`responsible_person`),
  CONSTRAINT `fk_data_operation` FOREIGN KEY (`operation_id`) REFERENCES `task_operation` (`operation_id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_data_enterprise` FOREIGN KEY (`enterprise_id`) REFERENCES `enterprise` (`enterprise_id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
  COMMENT = '数据表（文档 §4.5）';

SET FOREIGN_KEY_CHECKS = 1;
