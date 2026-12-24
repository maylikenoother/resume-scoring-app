# CV review migration | UK South development network
# Check without deploying: terraform init -backend=false && terraform validate
# Use separate state per lab. Keep state and saved plans out of Git.
terraform {
  required_version = ">= 1.6, < 2.0"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
  }
}

provider "azurerm" {
  features {}
}

locals {
  tags = {
    application = "cv-review"
    environment = "dev"
    managed_by  = "terraform"
  }
  network = "10.42.0.0/16"
}

resource "azurerm_resource_group" "lab" {
  name     = "rg-cv-review-dev-uks"
  location = "uksouth"
  tags     = local.tags
}

resource "azurerm_virtual_network" "lab" {
  name                = "vnet-cv-review-dev-uks"
  location            = azurerm_resource_group.lab.location
  resource_group_name = azurerm_resource_group.lab.name
  address_space       = [local.network]
  tags                = local.tags
}

# Reserve separate ranges for application compute and PostgreSQL.
# Delegation alone does not restrict traffic. Add access rules before workloads.
resource "azurerm_subnet" "tier" {
  for_each = {
    apps = { index = 0, service = "Microsoft.App/environments" }
    data = { index = 1, service = "Microsoft.DBforPostgreSQL/flexibleServers" }
  }
  name                 = "snet-${each.key}"
  resource_group_name  = azurerm_resource_group.lab.name
  virtual_network_name = azurerm_virtual_network.lab.name
  address_prefixes     = [cidrsubnet(local.network, 8, each.value.index)]

  delegation {
    name = each.key
    service_delegation {
      name    = each.value.service
      actions = ["Microsoft.Network/virtualNetworks/subnets/join/action"]
    }
  }
}

output "subnet_ids" {
  description = "Subnet IDs for the future Container Apps environment and database."
  value       = { for key, subnet in azurerm_subnet.tier : key => subnet.id }
}
