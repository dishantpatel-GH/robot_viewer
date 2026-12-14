import { computeRobotMass, computeLinkMass, formatMass, formatMassShare } from '../utils/MassCalculator.js';

/**
 * MassDisplay - the mass readout under the toolbar.
 * Always shows the whole robot's mass; when a link is hovered or selected it
 * adds that part's mass and the mass of the part with everything downstream.
 */
export class MassDisplay {
    constructor(root = document.getElementById('mass-summary')) {
        this.root = root;
        this.model = null;
        this.linkName = null;
        this.pinned = false;
    }

    setModel(model) {
        this.model = model?.links?.size ? model : null;
        this.linkName = null;
        this.pinned = false;
        this.render();
    }

    /**
     * @param {string|null} linkName - Hovered or selected link, null for none
     * @param {boolean} pinned - true when the link is a click selection
     */
    setActiveLink(linkName, pinned = false) {
        if (linkName === this.linkName && pinned === this.pinned) return;
        this.linkName = linkName || null;
        this.pinned = !!linkName && pinned;
        this.render();
    }

    refreshLanguage() {
        this.render();
    }

    t(key, fallback) {
        const text = window.i18n?.t(key);
        return text && text !== key ? text : fallback;
    }

    render() {
        const { root } = this;
        if (!root) return;

        const robot = computeRobotMass(this.model);
        root.replaceChildren();
        root.classList.toggle('visible', !!robot);
        if (!robot) return;

        const hasMass = robot.massLinkCount > 0;
        root.appendChild(this.createItem({
            label: this.t('robotMass', 'Robot mass'),
            value: hasMass ? formatMass(robot.mass) : this.t('massNoData', 'no mass data')
        }));
        if (!hasMass) return;

        const part = this.linkName ? computeLinkMass(this.model, this.linkName) : null;
        if (!part) {
            root.appendChild(this.createSeparator());
            const hint = document.createElement('div');
            hint.className = 'mass-item mass-hint';
            hint.textContent = this.t('massSelectHint', 'Click a part to see its mass');
            root.appendChild(hint);
            return;
        }

        root.appendChild(this.createSeparator());
        root.appendChild(this.createItem({
            label: this.pinned ? this.t('massSelected', 'Selected') : this.t('massHover', 'Hover'),
            name: part.name,
            value: formatMass(part.rigid.mass),
            share: formatMassShare(part.rigid.mass, robot.mass)
        }));

        // Only worth a second figure when links hang off this one through movable joints.
        const downstream = part.subtree.links.length - part.rigid.links.length;
        if (downstream > 0) {
            root.appendChild(this.createSeparator());
            root.appendChild(this.createItem({
                label: this.t('massWithChildren', 'With {n} child links').replace('{n}', downstream),
                value: formatMass(part.subtree.mass),
                share: formatMassShare(part.subtree.mass, robot.mass)
            }));
        }
    }

    createItem({ label, name, value, share }) {
        const item = document.createElement('div');
        item.className = 'mass-item';
        const add = (className, text) => {
            if (!text) return;
            const span = document.createElement('span');
            span.className = className;
            span.textContent = text;
            item.appendChild(span);
        };
        add('mass-label', label);
        add('mass-name', name);
        add('mass-value', value);
        add('mass-share', share);
        return item;
    }

    createSeparator() {
        const separator = document.createElement('div');
        separator.className = 'mass-separator';
        return separator;
    }
}
