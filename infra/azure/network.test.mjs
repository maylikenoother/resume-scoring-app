// Offline checks on the actual Terraform JSON. No SDK, network or credentials.
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
const infra = JSON.parse(read('network.tf.json')).resource
const rules = Object.values(infra.azurerm_network_security_rule).sort((a,b) => a.priority - b.priority)
const subnet = (tier, attr) => '$' + '{azurerm_subnet.tier["' + tier + '"].' + attr + '}'
const prefix = tier => subnet(tier, 'address_prefixes[0]')

test('PostgreSQL rules apply to the data subnet', () => {
  const binding = infra.azurerm_subnet_network_security_group_association.pg
  assert.equal(binding.subnet_id, subnet('data','id'))
  assert.equal(binding.network_security_group_id, '${azurerm_network_security_group.pg.id}')
  assert.equal(rules.length, 3)
  assert.deepEqual(rules.map(r => r.priority), [100,110,120])
  for (const r of rules) {
    assert.equal(r.network_security_group_name, '${azurerm_network_security_group.pg.name}')
    assert.equal(r.direction, 'Inbound')
    assert.equal(r.protocol, 'Tcp')
    assert.equal(r.destination_port_range, '5432')
    assert.equal(r.source_port_range, '*')
    assert.equal(r.destination_address_prefix, prefix('data'))
  }
})

for (const [tier,expected] of [['apps','Allow'], ['data','Allow'], ['unrelated','Deny']]) {
  test('first matching PostgreSQL rule for ' + tier + ' is ' + expected, () => {
    const match = rules.find(r => [prefix(tier),'*'].includes(r.source_address_prefix))
    assert.equal(match?.access, expected)
    if (expected === 'Deny') assert.equal(match.source_address_prefix, '*')
  })
}

test('private DNS link targets this VNet without VM auto-registration', () => {
  const link = infra.azurerm_private_dns_zone_virtual_network_link.pg
  assert.equal(link.virtual_network_id, '${azurerm_virtual_network.lab.id}')
  assert.equal(link.private_dns_zone_name, '${azurerm_private_dns_zone.pg.name}')
  assert.equal(link.registration_enabled, false)
  assert.equal(infra.azurerm_private_dns_zone.pg.name, 'cvreview.postgres.database.azure.com')
})

test('Terraform test uses a mock and only plans', () => {
  const spec = read('network.tftest.hcl')
  assert.match(spec, /mock_provider "azurerm" \{\}/)
  assert.equal(spec.match(/^run /gm)?.length, 1)
  assert.match(spec, /command = plan/)
  assert.doesNotMatch(spec, /command\s*=\s*apply/)
})