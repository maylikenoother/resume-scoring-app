# Terraform >= 1.7. No subscription or Azure credentials required.
mock_provider "azurerm" {}

run "network_contract" {
  command = plan

  assert {
    condition = (
      azurerm_subnet.tier["apps"].address_prefixes[0] == "10.42.0.0/24" &&
      azurerm_subnet.tier["data"].address_prefixes[0] == "10.42.1.0/24"
    )
    error_message = "The application and database ranges have changed."
  }

  assert {
    condition = (
      azurerm_private_dns_zone.pg.name == "cvreview.postgres.database.azure.com" &&
      !azurerm_private_dns_zone_virtual_network_link.pg.registration_enabled
    )
    error_message = "Check the PostgreSQL DNS zone and VM auto-registration."
  }

  assert {
    condition = length([
      for rule in [azurerm_network_security_rule.apps, azurerm_network_security_rule.data, azurerm_network_security_rule.other] : rule.name
      if rule.access == "Deny" && rule.destination_port_range == "5432" && rule.source_address_prefix == "*" && rule.priority == 120
    ]) == 1
    error_message = "Missing final deny for other PostgreSQL clients."
  }
}