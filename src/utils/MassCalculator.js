/**
 * Mass queries on the unified robot model.
 *
 * The link tree is read the same way the structure graph reads it:
 *   - a joint connects joint.parent -> joint.child
 *   - a link with userData.parentName and no joint to that parent is welded
 *     to it (MJCF child bodies without joints)
 */

/** Mass of one link in kg; 0 when the link has no usable inertial mass. */
export function getLinkMass(link) {
    const mass = Number(link?.inertial?.mass);
    return Number.isFinite(mass) && mass > 0 ? mass : 0;
}

/**
 * Map<parentName, Map<childName, isRigid>>.
 * Several joints may connect the same pair (MJCF bodies with more than one
 * joint); the pair is rigid only if every one of them is fixed.
 */
function buildChildMap(model) {
    const childMap = new Map();
    const add = (parent, child, rigid) => {
        if (!parent || !child || parent === child || !model.links.has(child)) return;
        let edges = childMap.get(parent);
        if (!edges) {
            edges = new Map();
            childMap.set(parent, edges);
        }
        edges.set(child, edges.has(child) ? edges.get(child) && rigid : rigid);
    };

    model.joints?.forEach(joint => add(joint.parent, joint.child, joint.type === 'fixed'));
    model.links.forEach((link, name) => {
        const parent = link.userData?.parentName;
        if (parent && !childMap.get(parent)?.has(name)) add(parent, name, true);
    });

    return childMap;
}

/** Link names reachable from rootName (root first), optionally through rigid connections only. */
function collectLinks(childMap, rootName, rigidOnly) {
    const names = [rootName];
    const seen = new Set(names);
    for (let i = 0; i < names.length; i++) {
        const edges = childMap.get(names[i]);
        if (!edges) continue;
        edges.forEach((rigid, child) => {
            if (seen.has(child) || (rigidOnly && !rigid)) return;
            seen.add(child);
            names.push(child);
        });
    }
    return names;
}

function sumMass(model, names) {
    let mass = 0;
    let massLinkCount = 0;
    for (const name of names) {
        const linkMass = getLinkMass(model.links.get(name));
        if (linkMass > 0) {
            mass += linkMass;
            massLinkCount++;
        }
    }
    return { mass, massLinkCount };
}

/**
 * Whole-robot mass.
 * @returns {{mass: number, linkCount: number, massLinkCount: number}|null}
 */
export function computeRobotMass(model) {
    if (!model?.links) return null;
    const names = Array.from(model.links.keys());
    return { ...sumMass(model, names), linkCount: names.length };
}

/**
 * Mass of one link, seen three ways:
 *   own     - the link alone
 *   rigid   - the link plus everything welded to it through fixed joints
 *             (one rigid body, the group the hover panel reports)
 *   subtree - the link plus every link downstream of it (e.g. a whole arm
 *             when asked for the shoulder link)
 * @returns {object|null} null when the model has no such link
 */
export function computeLinkMass(model, linkName) {
    if (!model?.links?.has(linkName)) return null;

    const childMap = buildChildMap(model);
    const rigidLinks = collectLinks(childMap, linkName, true);
    const subtreeLinks = collectLinks(childMap, linkName, false);

    return {
        name: linkName,
        own: getLinkMass(model.links.get(linkName)),
        rigid: { ...sumMass(model, rigidLinks), links: rigidLinks },
        subtree: { ...sumMass(model, subtreeLinks), links: subtreeLinks },
        robot: computeRobotMass(model)
    };
}

/**
 * Every link in model order with its own mass (0 when it has none),
 * plus the robot total the rows add up to.
 * @returns {{rows: Array<{name: string, mass: number}>, robot: object}|null}
 */
export function computeLinkMassTable(model) {
    const robot = computeRobotMass(model);
    if (!robot) return null;

    const rows = [];
    model.links.forEach((link, name) => rows.push({ name, mass: getLinkMass(link) }));
    return { rows, robot };
}

/** "35.115 kg" from 1 kg up, "0.0745 kg" below that. */
export function formatMass(mass) {
    if (!Number.isFinite(mass)) return 'N/A';
    return `${mass.toFixed(mass >= 1 ? 3 : 4)} kg`;
}

/** Share of the robot's mass as "12.9%"; empty when the robot has no mass. */
export function formatMassShare(mass, robotMass) {
    if (!(robotMass > 0) || !Number.isFinite(mass)) return '';
    return `${(mass / robotMass * 100).toFixed(1)}%`;
}
