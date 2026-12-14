import test from 'node:test';
import assert from 'node:assert/strict';

import { UnifiedRobotModel, Link, Joint, InertialProperties } from '../../src/models/UnifiedRobotModel.js';
import { computeRobotMass, computeLinkMass, computeLinkMassTable, formatMass, formatMassShare } from '../../src/utils/MassCalculator.js';

function addLink(model, name, mass) {
    const link = new Link(name);
    if (mass !== undefined) {
        link.inertial = new InertialProperties();
        link.inertial.mass = mass;
    }
    model.addLink(link);
    return link;
}

function addJoint(model, name, type, parent, child) {
    const joint = new Joint(name, type);
    joint.parent = parent;
    joint.child = child;
    model.addJoint(joint);
}

/**
 * base(10) ─fixed─ imu(0.5)
 *    └─revolute─ shoulder(2) ─fixed─ cover(0.25)
 *                    └─revolute─ elbow(1) ─prismatic─ gripper(no inertial)
 */
function buildArm() {
    const model = new UnifiedRobotModel();
    addLink(model, 'base', 10);
    addLink(model, 'imu', 0.5);
    addLink(model, 'shoulder', 2);
    addLink(model, 'cover', 0.25);
    addLink(model, 'elbow', 1);
    addLink(model, 'gripper');
    addJoint(model, 'imu_joint', 'fixed', 'base', 'imu');
    addJoint(model, 'shoulder_joint', 'revolute', 'base', 'shoulder');
    addJoint(model, 'cover_joint', 'fixed', 'shoulder', 'cover');
    addJoint(model, 'elbow_joint', 'revolute', 'shoulder', 'elbow');
    addJoint(model, 'gripper_joint', 'prismatic', 'elbow', 'gripper');
    model.rootLink = 'base';
    return model;
}

test('robot mass sums every link and counts the ones that carry mass', () => {
    const robot = computeRobotMass(buildArm());
    assert.equal(robot.mass, 13.75);
    assert.equal(robot.linkCount, 6);
    assert.equal(robot.massLinkCount, 5);
});

test('a link reports its own mass, its rigid group and everything downstream', () => {
    const shoulder = computeLinkMass(buildArm(), 'shoulder');

    assert.equal(shoulder.own, 2);
    assert.deepEqual(shoulder.rigid.links, ['shoulder', 'cover']);
    assert.equal(shoulder.rigid.mass, 2.25);
    assert.deepEqual([...shoulder.subtree.links].sort(), ['cover', 'elbow', 'gripper', 'shoulder']);
    assert.equal(shoulder.subtree.mass, 3.25);
    assert.equal(shoulder.robot.mass, 13.75);
});

test('the root link subtree is the whole robot', () => {
    const base = computeLinkMass(buildArm(), 'base');

    assert.deepEqual(base.rigid.links, ['base', 'imu']);
    assert.equal(base.rigid.mass, 10.5);
    assert.equal(base.subtree.mass, base.robot.mass);
    assert.equal(base.subtree.links.length, 6);
});

test('links without usable inertial data weigh nothing', () => {
    const model = buildArm();
    model.links.get('elbow').inertial.mass = NaN;
    model.links.get('cover').inertial.mass = -1;

    const gripper = computeLinkMass(model, 'gripper');
    assert.equal(gripper.own, 0);
    assert.equal(gripper.rigid.massLinkCount, 0);
    assert.equal(computeRobotMass(model).mass, 12.5);
    assert.equal(computeLinkMass(model, 'missing'), null);
});

test('MJCF bodies without a joint are welded to their parent', () => {
    const model = new UnifiedRobotModel();
    addLink(model, 'torso', 5);
    addLink(model, 'camera', 0.2).userData.parentName = 'torso';
    addLink(model, 'arm', 1).userData.parentName = 'torso';
    // A body can carry several joints to the same parent
    addJoint(model, 'arm_pitch', 'revolute', 'torso', 'arm');
    addJoint(model, 'arm_roll', 'revolute', 'torso', 'arm');

    const torso = computeLinkMass(model, 'torso');
    assert.deepEqual(torso.rigid.links, ['torso', 'camera']);
    assert.equal(torso.rigid.mass, 5.2);
    assert.equal(torso.subtree.mass, 6.2);
    assert.equal(torso.subtree.links.length, 3);
});

test('closed kinematic loops are counted once', () => {
    const model = new UnifiedRobotModel();
    addLink(model, 'a', 1);
    addLink(model, 'b', 2);
    addLink(model, 'c', 4);
    addJoint(model, 'ab', 'revolute', 'a', 'b');
    addJoint(model, 'bc', 'revolute', 'b', 'c');
    addJoint(model, 'ca', 'revolute', 'c', 'a');

    const a = computeLinkMass(model, 'a');
    assert.equal(a.subtree.mass, 7);
    assert.equal(a.subtree.links.length, 3);
});

test('the link table lists every link in model order and adds up to the robot mass', () => {
    const { rows, robot } = computeLinkMassTable(buildArm());

    assert.deepEqual(rows.map(row => row.name), ['base', 'imu', 'shoulder', 'cover', 'elbow', 'gripper']);
    assert.deepEqual(rows.map(row => row.mass), [10, 0.5, 2, 0.25, 1, 0]);
    assert.equal(rows.reduce((sum, row) => sum + row.mass, 0), robot.mass);
    assert.equal(computeLinkMassTable(null), null);
});

test('mass and share formatting', () => {
    assert.equal(formatMass(35.11514202), '35.115 kg');
    assert.equal(formatMass(0.074512), '0.0745 kg');
    assert.equal(formatMass(NaN), 'N/A');
    assert.equal(formatMassShare(2.25, 13.75), '16.4%');
    assert.equal(formatMassShare(1, 0), '');
});
