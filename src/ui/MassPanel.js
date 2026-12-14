import { computeLinkMassTable, formatMassShare } from '../utils/MassCalculator.js';

/**
 * MassPanel - floating panel listing the mass of every link,
 * with the mass of the whole robot at the end.
 */
export class MassPanel {
    constructor() {
        this.panel = document.getElementById('floating-mass-panel');
        this.list = document.getElementById('mass-list');
        this.totalRow = document.getElementById('mass-total');
        this.totalValue = document.getElementById('mass-total-value');
        this.totalShare = document.getElementById('mass-total-share');
        this.model = null;
        this.activeLink = null;
        this.rows = new Map(); // Map<linkName, row element>

        // Called with a link name when a row is clicked
        this.onSelectLink = null;

        this.list?.addEventListener('click', (event) => {
            const row = event.target.closest('.mass-row');
            if (row) this.onSelectLink?.(row.dataset.link);
        });
    }

    setModel(model) {
        this.model = model?.links?.size ? model : null;
        this.activeLink = null;
        this.render();
    }

    /**
     * Mark the row of the hovered or selected link
     * @param {string|null} linkName
     * @param {boolean} isSelected - a click selection is scrolled into view, a hover is not
     */
    setActiveLink(linkName, isSelected = false) {
        this.rows.get(this.activeLink)?.classList.remove('active');
        this.activeLink = linkName || null;

        const row = this.rows.get(this.activeLink);
        if (!row) return;
        row.classList.add('active');
        if (isSelected && this.isOpen()) {
            row.scrollIntoView({ block: 'nearest' });
        }
    }

    isOpen() {
        return !!this.panel && getComputedStyle(this.panel).display !== 'none';
    }

    refreshLanguage() {
        this.render();
    }

    render() {
        if (!this.list) return;

        const table = computeLinkMassTable(this.model);
        this.rows.clear();
        this.list.replaceChildren();
        this.totalRow?.classList.toggle('empty', !table);

        if (!table) {
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            empty.textContent = window.i18n?.t('noModel') || 'No model loaded';
            this.list.appendChild(empty);
            return;
        }

        const { rows, robot } = table;
        const hasMass = robot.massLinkCount > 0;

        for (const { name, mass } of rows) {
            const row = document.createElement('div');
            row.className = 'mass-table-row mass-row';
            row.classList.toggle('massless', !(mass > 0));
            row.dataset.link = name;
            row.title = name;
            row.append(
                this.createCell('mass-cell-name', name),
                this.createCell('mass-cell-value', mass > 0 ? mass.toFixed(4) : '—'),
                this.createCell('mass-cell-share', mass > 0 ? formatMassShare(mass, robot.mass) : '')
            );
            this.list.appendChild(row);
            this.rows.set(name, row);
        }

        if (this.totalValue) this.totalValue.textContent = hasMass ? robot.mass.toFixed(4) : '—';
        if (this.totalShare) this.totalShare.textContent = hasMass ? '100%' : '';

        this.rows.get(this.activeLink)?.classList.add('active');
    }

    createCell(className, text) {
        const cell = document.createElement('span');
        cell.className = className;
        cell.textContent = text;
        return cell;
    }
}
