// Consecutive erasers belong to the preceding non-erase layer.
export function maskGroups(layers) {
    const groups = []
    layers.forEach((layer, index) => {
        if (layer.kind !== 'erase') groups.push({ start: index, end: index + 1 })
        else if (groups.length) groups[groups.length - 1].end = index + 1
    })
    return groups
}
export function changeMaskStack(layers, index, action) {
    const groups = maskGroups(layers)
    if (!Number.isInteger(index) || index < 0 || index >= groups.length) return null
    const group = groups[index]
    if (action === 'visibility' || action === 'invert') {
        const next = layers.slice()
        const key = action === 'visibility' ? 'visible' : 'inverted'
        next[group.start] = { ...next[group.start], [key]: !next[group.start][key] }
        return next

    }
    const chunks = groups.map(({ start, end }) => layers.slice(start, end))
    if (action === 'delete') chunks.splice(index, 1)
    else if (action === 'raise' || action === 'lower') {
        const target = index + (action === 'raise' ? 1 : -1)
        if (target < 0 || target >= chunks.length) return null
        const moving = chunks[index]
        chunks[index] = chunks[target]
        chunks[target] = moving
    }
    else return null
    // Preserve unattached legacy erasers without assigning them to a new layer.
    return [...layers.slice(0, groups[0].start), ...chunks.flat()]
}