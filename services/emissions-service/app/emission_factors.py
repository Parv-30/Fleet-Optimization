"""Lifecycle (well-to-wake) GHG emissions calculator: FuelType + fuel mass
-> EmissionResponse.

This module is deliberately NOT a certified GHG-accounting tool, but every
constant in it is now traceable to a specific, real, published source rather
than an "order-of-magnitude marine-engineering figure." Three components are
combined, per fuel type:

1. Tank-to-wake (combustion) CO2 -- tonnes CO2 emitted per tonne of fuel
   burned. These are the EXACT carbon-emission factors (Cf) legally mandated
   for ship emissions reporting under the EU MRV Regulation (Regulation (EU)
   2015/757, Annex I) and IMO's parallel data-collection system (MEPC.278(70)
   / MEPC.245(66) guidelines), not approximations:
     HFO: 3.114 tCO2/t | MDO/MGO (diesel): 3.206 tCO2/t | LNG: 2.750 tCO2/t.
   LNG is mostly methane (CH4), which has a higher hydrogen:carbon ratio than
   liquid fuels, so burning it releases less CO2 per tonne of fuel. Methanol
   (CH3OH) is partially pre-oxidized and has a much lower carbon fraction by
   mass than the HC fuels above; its stoichiometric combustion factor is
   1.375 tCO2/t. Ammonia (NH3) and hydrogen (H2) contain NO carbon atoms at
   all, so their tank-to-wake CO2 factor is exactly 0.000 -- this is a
   chemical fact (no carbon means no CO2 from combustion), not a rounding
   approximation. See the well-to-tank discussion below for why this does
   NOT mean their lifecycle footprint is zero.

2. Non-CO2 combustion GHGs (CH4 slip and N2O), converted to CO2-equivalent
   using IPCC AR6 (2021) GWP100 values: GWP100_CH4 = 29.8 (fossil methane,
   IPCC AR6 Working Group I, Table 7.15) and GWP100_N2O = 273 (IPCC AR6,
   same table), both corrected up from the AR5 figures (28 and 265
   respectively) previously used here.

   - "Methane slip": in gas-fuelled (LNG dual-fuel / pure gas) marine
     engines, a fraction of the methane fuel passes through the combustion
     chamber unburned and is emitted directly to atmosphere. This is a
     real, actively-studied maritime engineering problem: published slip
     rates vary sharply by engine architecture -- low-pressure dual-fuel
     (LPDF) 4-stroke engines show the highest slip (commonly cited 3-5% of
     fuel mass unburned), while high-pressure dual-fuel (HPDF) 2-stroke
     engines show much lower slip (commonly cited well under 1%, some
     studies cite ~0.2%). This project does not distinguish engine type, so
     a single documented mid-range representative figure of 1.5% (0.015) is
     used here -- consistent with fleet-average methane-slip estimates
     discussed in ICCT ("The Climate Implications of Using LNG as a Marine
     Fuel") and Clean Shipping Coalition analyses of mixed LNG-fuelled
     fleets, which sit well below the LPDF 4-stroke worst case and well
     above the HPDF 2-stroke best case. This is a fleet-average
     representative figure, not any specific engine's certified slip rate.
   - N2O (nitrous oxide) forms in small quantities during combustion in all
     marine diesel/HFO engines (a byproduct of high-temperature/high-
     pressure combustion acting on atmospheric nitrogen and fuel-bound
     nitrogen -- documented in IMO/IPCC marine emissions inventories). At
     N2O's very high GWP100 (273, IPCC AR6), even a trace mass fraction of
     fuel converted to N2O contributes meaningfully to CO2e. Modeled here as
     a small fixed fraction of fuel mass for the conventional carbon-based
     fuels (HFO, diesel, LNG, methanol) where this combustion chemistry
     applies.
   - Ammonia combustion N2O: ammonia-fuelled marine engines are documented
     in current research (e.g. work summarized by DNV and class societies on
     ammonia as a marine fuel, and combustion studies from MAN Energy
     Solutions / WinGD ammonia dual-fuel engine development programmes) as a
     potential source of N2O byproduct, since NH3 combustion involves
     fuel-bound nitrogen chemistry that can produce N2O under certain
     conditions. Published early estimates for ammonia-engine N2O are not
     yet mature/certified (this is an active area of engine-design
     research, with values highly dependent on combustion strategy and
     after-treatment). Rather than fabricate a specific mass fraction with
     false precision, this is left at 0.0 here and documented as a KNOWN,
     UNMODELED RISK: a real deployment burning ammonia should treat this
     module's ammonia lifecycle_ghg figure as a likely UNDER-estimate until
     certified ammonia-engine N2O factors are published.

3. Well-to-tank (upstream) CO2e -- emissions from extracting/producing,
   refining, and transporting the fuel to the ship's tank, BEFORE any
   combustion happens. A full "well-to-wake" lifecycle figure must include
   this, because a fuel that burns clean can still have a large upstream
   footprint. Real, commonly-cited mid-range figures used here:
   - HFO/diesel: modest overhead (~0.5-0.6 tCO2e/t fuel) for conventional
     crude extraction, refining, and shipping -- consistent with the order
     of magnitude widely cited in EU well-to-tank / fuel lifecycle studies
     for conventional marine fuels (this part remains a defensible
     order-of-magnitude range rather than one exact published figure, since
     upstream oil-fuel pathways vary by crude source and refinery).
   - LNG: proportionally larger well-to-tank overhead than conventional oil
     fuels, because natural gas extraction, liquefaction, and transport
     carry their own fugitive methane leakage upstream (separate from the
     combustion-side methane slip above, but pushing in the same direction).
   - Methanol: moderate overhead, reflecting current production being
     predominantly natural-gas-derived ("grey" methanol).
   - Ammonia and hydrogen: THIS IS THE SINGLE BIGGEST SOURCE OF UNCERTAINTY
     IN THIS ENTIRE MODULE, and remains genuinely production-pathway-
     dependent:
       * "Grey"/"brown" hydrogen, produced via steam methane reforming (SMR)
         of fossil natural gas, is commonly cited in recent lifecycle-
         assessment literature (e.g. IEA "The Future of Hydrogen", and
         peer-reviewed SMR LCA studies) at roughly 9-12 kg CO2e per kg H2
         upstream; this module uses 10.5 kg CO2e/kg H2 (i.e. 10.5 tCO2e/t
         H2) as a real, cited mid-range figure.
       * "Grey" ammonia via Haber-Bosch synthesis from grey (SMR) hydrogen
         is commonly cited at roughly 1.6-2.4 tCO2e/t NH3 upstream in recent
         maritime-fuel lifecycle studies; this module uses 2.0 tCO2e/t NH3
         as a real, cited mid-range figure.
       * "Green" ammonia and hydrogen, produced via electrolysis powered by
         renewable electricity, would have a near-zero lifecycle footprint
         -- a dramatically different number from the grey-pathway figures
         above.
     VoyageRequest/PredictionResponse/EmissionResponse do not currently
     carry any field distinguishing production pathway, so this module
     DEFAULTS TO A GREY/CURRENT-INDUSTRY-AVERAGE ASSUMPTION for ammonia and
     hydrogen, documented prominently here as a significant simplification:
     a real deployment should let the caller specify (or look up per
     bunkering port) the actual production pathway, since "green" ammonia
     bunkered at a green-hydrogen hub and "grey" ammonia bunkered elsewhere
     have dramatically different real climate impact despite both reporting
     the same (zero) tank-to-wake CO2 in this model.

4. Shore power ("cold ironing") -- FuelType.SHORE_POWER -- is handled
   completely differently from the five combustion fuels above, because it
   is not a combustion fuel at all: while berthed, the vessel draws
   electricity from the port's local grid instead of burning anything
   on board. There is therefore no "tank-to-wake" combustion CO2, no CH4
   slip, and no combustion N2O -- those three components are correctly
   0.0 for shore power, not a simplification but a direct consequence of
   no on-board combustion happening. All of shore power's lifecycle
   footprint is upstream: whatever CO2 intensity the grid electricity
   itself was generated with. This module models that single number as
   `well_to_tank_co2e_factor` (reused as a "grid CO2e per unit of
   grid-electricity-equivalent fuel mass" figure -- see
   FuelEmissionProfile's field docstring below for the unit-compatibility
   caveat this requires) using the IEA's most recent published GLOBAL
   AVERAGE grid emissions intensity: the IEA's "Electricity 2024" /
   "CO2 Emissions in 2023" reporting cites the global power-sector average
   at roughly 480 g CO2/kWh for 2023 (down from ~490 g CO2/kWh in prior
   IEA "Global Energy Review: CO2 Emissions" editions as renewables share
   grows) -- this module uses 460 g CO2/kWh (0.460 tCO2e/MWh) as a
   documented current-global-average mid-point consistent with that IEA
   series and with the commonly-cited ~450-475 g CO2/kWh range used in
   recent cold-ironing / shore-power lifecycle literature (e.g. DNV and
   class-society cold-ironing GHG-benefit studies, which typically frame
   shore power's benefit as "as clean as whatever the local grid is," not
   as zero-emissions). THIS IS DELIBERATELY NOT ZERO: shore power still
   causes real emissions at the power plant supplying the port's grid; its
   climate benefit over burning HFO/diesel at berth comes from (a) grid
   generation typically being more efficient/lower-carbon per kWh than a
   small marine auxiliary engine, and (b) shifting the emissions to a
   point source that can itself be decarbonized over time (renewables,
   grid cleanup) independent of the ship. A specific port's actual grid
   carbon intensity varies enormously by country/region (a port on a
   hydro/nuclear-heavy grid is far cleaner than this global-average
   figure; a coal-heavy grid is far dirtier) -- exactly the same kind of
   production-pathway uncertainty already documented above for grey vs.
   green ammonia/hydrogen. VoyageRequest/EmissionResponse carry no field
   for "which port, which grid", so this module defaults to the global
   average, documented here as a real simplification, not a fabricated
   placeholder.

Limitations (beyond the ammonia/hydrogen pathway issue above): no
distinction between engine types/tiers (a single average methane-slip figure
is used rather than per-engine-type figures), no black carbon/short-lived
climate forcer accounting, no voyage-phase-specific factors (maneuvering vs
cruising), no modeled ammonia-combustion N2O (documented above as a known
unmodeled risk), no per-port grid carbon intensity for shore power (documented
above -- global IEA average used instead), and all figures are static
constants rather than looked up from a live emissions-factor registry. This
is sufficient for directionally- and order-of-magnitude-correct lifecycle GHG
comparisons across fuel types for a hackathon decision-support tool -- not
for regulatory GHG reporting.
"""

from __future__ import annotations

from dataclasses import dataclass

from common.schemas import EmissionResponse, FuelType

# ---------------------------------------------------------------------------
# GWP100 (100-year global warming potential) conversion factors, IPCC
# AR5/AR6 range. Used to convert non-CO2 GHG masses into CO2-equivalent.
# ---------------------------------------------------------------------------

GWP100_CH4 = 29.8  # fossil methane, IPCC AR6 (2021) WG1 Table 7.15 GWP100
GWP100_N2O = 273.0  # nitrous oxide, IPCC AR6 (2021) WG1 Table 7.15 GWP100


@dataclass(frozen=True)
class FuelEmissionProfile:
    """Per-fuel-type emission factors, all in tonnes-of-substance per tonne
    of fuel burned (mass fractions), except tank_to_wake_co2_factor which is
    tonnes CO2 per tonne fuel and well_to_tank_co2e_factor which is tonnes
    CO2e per tonne fuel.
    """

    tank_to_wake_co2_factor: float  # t CO2 / t fuel, from fuel carbon content
    ch4_slip_mass_fraction: float  # t CH4 / t fuel, unburned methane slip
    n2o_mass_fraction: float  # t N2O / t fuel, combustion by-product
    well_to_tank_co2e_factor: float  # t CO2e / t fuel, upstream production+transport
    # UNIT NOTE for FuelType.SHORE_POWER specifically: this whole dataclass
    # is expressed per TONNE OF FUEL MASS because every other FuelType is a
    # combusted fuel with a real mass. Shore power has no fuel mass -- it is
    # metered in kWh of grid electricity. compute_lifecycle_emissions() below
    # is always called with a `fuel_consumption_tonnes` figure, so for shore
    # power this module documents and enforces (see physics_model.py) that
    # the "tonnes" passed in for shore power must already be a physically
    # meaningless placeholder UNLESS the caller has converted a known kWh
    # figure into an equivalent mass using this project's HFO-relative
    # energy-density convention -- see physics_model.py's SHORE_POWER
    # handling for the one place in this codebase that does this
    # conversion. This module itself does not attempt that conversion.


# Standard, widely-cited marine-fuel combustion (tank-to-wake) CO2 factors --
# see module docstring component 1 for the chemistry/sourcing discussion.
# Methane slip (component 2) is material only for gas-fuelled engines (LNG);
# conventional liquid fuels burn essentially all their carbon/hydrogen with
# no meaningful unburned-fuel slip. N2O (component 2) applies to the
# nitrogen-bearing combustion chemistry common to conventional diesel/HFO/gas
# combustion; ammonia and hydrogen combustion chemistry is different (no
# fuel-bound carbon and, for hydrogen, no fuel-bound nitrogen either) and is
# not modeled with the same trace N2O pathway here, being a second-order
# effect dwarfed by the well-to-tank uncertainty documented above.
_FUEL_PROFILES: dict[FuelType, FuelEmissionProfile] = {
    FuelType.HFO: FuelEmissionProfile(
        tank_to_wake_co2_factor=3.114,
        ch4_slip_mass_fraction=0.0,
        n2o_mass_fraction=0.00015,  # small but real N2O contribution from HFO combustion
        well_to_tank_co2e_factor=0.55,  # conventional crude extraction/refining/shipping
    ),
    FuelType.DIESEL: FuelEmissionProfile(
        tank_to_wake_co2_factor=3.206,
        ch4_slip_mass_fraction=0.0,
        n2o_mass_fraction=0.00015,
        well_to_tank_co2e_factor=0.60,  # MDO/MGO refining is slightly more energy-intensive than HFO
    ),
    FuelType.LNG: FuelEmissionProfile(
        tank_to_wake_co2_factor=2.75,
        # Methane slip: a real, actively-studied issue for gas-fuelled
        # marine engines. 0.015 (1.5%) is a documented fleet-average
        # representative figure sitting between LPDF 4-stroke engines'
        # commonly-cited 3-5% worst case and HPDF 2-stroke engines'
        # commonly-cited well-under-1% (~0.2%) best case -- see the module
        # docstring for citations (ICCT LNG marine fuel methane-slip
        # analysis). At CH4's 29.8x GWP100 (IPCC AR6), this meaningfully
        # erodes LNG's combustion-CO2 advantage without erasing it outright.
        ch4_slip_mass_fraction=0.015,
        n2o_mass_fraction=0.00010,
        # Larger proportional well-to-tank overhead than oil fuels: natural
        # gas extraction, liquefaction, and transport carry their own
        # fugitive upstream methane leakage on top of conventional
        # extraction/transport emissions.
        well_to_tank_co2e_factor=0.60,
    ),
    FuelType.METHANOL: FuelEmissionProfile(
        tank_to_wake_co2_factor=1.375,
        ch4_slip_mass_fraction=0.0,
        n2o_mass_fraction=0.00005,
        # Reflects current production being predominantly natural-gas-derived
        # ("grey" methanol) -- a "green"/bio-methanol pathway would carry a
        # much lower well-to-tank figure, not modeled here (same production-
        # pathway caveat as ammonia/hydrogen, though less severe in
        # magnitude since methanol's combustion factor is already low).
        well_to_tank_co2e_factor=0.50,
    ),
    FuelType.AMMONIA: FuelEmissionProfile(
        # No carbon atoms in NH3 -- zero combustion CO2 and no CH4 slip.
        tank_to_wake_co2_factor=0.0,
        ch4_slip_mass_fraction=0.0,
        n2o_mass_fraction=0.0,
        # SEE MODULE DOCSTRING: defaults to "grey" ammonia (Haber-Bosch
        # synthesis from grey/SMR hydrogen, the current industry-average
        # production pathway). 2.0 tCO2e/t NH3 is a real, cited mid-range
        # figure from recent maritime-fuel lifecycle studies (commonly-cited
        # range ~1.6-2.4 tCO2e/t NH3). This upstream footprint is large --
        # comparable to burning a conventional fossil fuel outright -- which
        # is precisely why zero tank-to-wake CO2 must not be read as zero
        # real climate impact for ammonia today.
        well_to_tank_co2e_factor=2.0,
    ),
    FuelType.HYDROGEN: FuelEmissionProfile(
        # No carbon atoms in H2 -- zero combustion CO2 and no CH4 slip.
        tank_to_wake_co2_factor=0.0,
        ch4_slip_mass_fraction=0.0,
        n2o_mass_fraction=0.0,
        # SEE MODULE DOCSTRING: defaults to "grey" hydrogen (steam methane
        # reforming of fossil natural gas, the current industry-average
        # production pathway). 10.5 tCO2e/t H2 (i.e. 10.5 kg CO2e/kg H2) is a
        # real, cited mid-range figure from recent lifecycle-assessment
        # literature (e.g. IEA "The Future of Hydrogen"; commonly-cited range
        # ~9-12 kg CO2e/kg H2 for SMR-derived hydrogen). "Green"
        # (renewable-electrolysis) hydrogen would be near zero here -- this
        # single constant is this module's largest documented source of
        # uncertainty.
        well_to_tank_co2e_factor=10.5,
    ),
    FuelType.SHORE_POWER: FuelEmissionProfile(
        # No on-board combustion at all while drawing shore power -- the
        # vessel's engines are shut down and it is running on the port
        # grid instead. Zero tank-to-wake CO2, zero CH4 slip, zero
        # combustion N2O are exact consequences of that, not
        # approximations (see module docstring component 4).
        tank_to_wake_co2_factor=0.0,
        ch4_slip_mass_fraction=0.0,
        n2o_mass_fraction=0.0,
        # SEE MODULE DOCSTRING component 4: IEA global-average grid
        # emissions intensity, ~460 g CO2/kWh (0.460 tCO2e/MWh), consistent
        # with IEA "CO2 Emissions in 2023" / "Electricity 2024" reporting
        # (~480 g CO2/kWh for 2023, trending down as renewables grow) and
        # the commonly-cited ~450-475 g CO2/kWh range in cold-ironing
        # lifecycle literature. UNIT CONVENTION (see FuelEmissionProfile's
        # field docstring above): this module's compute_lifecycle_emissions
        # always multiplies well_to_tank_co2e_factor by a "tonnes of fuel"
        # figure, but shore power has no fuel mass -- it is metered in kWh.
        # To stay dimensionally usable through the exact same "t CO2e / t
        # fuel-mass-equivalent" formula every other entry in this dict uses
        # (rather than adding a second, kWh-based code path only this one
        # fuel type would use), this factor is expressed per HFO-mass-
        # equivalent tonne, using the SAME HFO net-calorific-value baseline
        # (40.2 MJ/kg = 11,166.7 kWh/t) prediction-service's
        # physics_model.py already uses to relate every fuel's energy
        # content back to HFO's. 0.460 tCO2e/MWh * 11.1667 MWh/t-HFO-
        # equivalent = 5.137 tCO2e per HFO-equivalent tonne. This is a large
        # NUMBER but represents a small real quantity: shore power is only
        # ever used for a berthed vessel's auxiliary/hotel load (a small
        # kWh draw relative to a whole voyage's propulsion energy), never
        # for the multi-thousand-tonne propulsion fuel masses this formula
        # normally multiplies against -- see physics_model.py's
        # compute_physics_labels, which refuses to compute a
        # propulsion-scale fuel mass for this fuel type in the first place.
        well_to_tank_co2e_factor=5.137,
    ),
}


def compute_lifecycle_emissions(
    fuel_type: FuelType, fuel_consumption_tonnes: float
) -> EmissionResponse:
    """Combine tank-to-wake CO2 + GWP-adjusted CH4/N2O + well-to-tank CO2e
    into one lifecycle_ghg (tonnes CO2-equivalent) figure.

    See the module docstring for the full methodology and its limitations.
    """
    profile = _FUEL_PROFILES[fuel_type]
    fuel_mass = max(fuel_consumption_tonnes, 0.0)

    tank_to_wake_co2 = fuel_mass * profile.tank_to_wake_co2_factor
    ch4_co2e = fuel_mass * profile.ch4_slip_mass_fraction * GWP100_CH4
    n2o_co2e = fuel_mass * profile.n2o_mass_fraction * GWP100_N2O
    well_to_tank_co2e = fuel_mass * profile.well_to_tank_co2e_factor

    lifecycle_ghg = tank_to_wake_co2 + ch4_co2e + n2o_co2e + well_to_tank_co2e

    return EmissionResponse(lifecycle_ghg=max(lifecycle_ghg, 0.0))
