import React from 'react';
import { WorldCanvas } from './components/WorldCanvas';
import { StarfighterCanvas } from './components/StarfighterCanvas';
import { TacticalHud } from './components/TacticalHud';
import { TitleOverlay } from './components/TitleOverlay';
import { HangarModal } from './components/HangarModal';
import { FieldGuideModal } from './components/FieldGuideModal';
import { EngineInspectorDrawer } from './components/EngineInspectorDrawer';
import { GameOverModal, PauseOverlay } from './components/PauseAndSummaryModals';
import { useSolarisGame } from './game/useSolarisGame';

const App: React.FC = () => {
  const {
    screen,
    setScreen,
    sectorId,
    selectSector,
    mode,
    setMode,
    viewMode,
    setViewMode,
    photoMode,
    setPhotoMode,
    saveData,
    settings,
    updateSettings,
    applyGraphicsPreset,
    telemetry,
    callouts,
    runSummary,
    liveStateRef,
    isInspectorOpen,
    setIsInspectorOpen,
    isGuideOpen,
    setIsGuideOpen,
    launchMission,
    firePulseCannon,
    fireHomingMissile,
    triggerBarrelRoll,
    triggerEmpShockwave,
    unlockOrEquipChassis,
    equipLivery,
    purchaseUpgrade,
    setVirtualInput,
    toggleSound,
    endMissionEarly,
  } = useSolarisGame();

  const shieldRatio =
    telemetry.maxShield > 0 ? Math.max(0, Math.min(1, telemetry.shield / telemetry.maxShield)) : 0;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#06080E] text-slate-100">
      {/* Layer 1: Full-Viewport Custom WebGL2 Raymarched 3D World & Depth-Tested Items */}
      <WorldCanvas
        liveStateRef={liveStateRef}
        sectorId={sectorId}
        settings={settings}
        isPlaying={screen === 'playing'}
      />

      {/* Layer 2: Real-Time WebGL2 3D Raymarched Starfighter in Chase View */}
      {screen === 'playing' && viewMode === 'chase' && (
        <StarfighterCanvas
          chassisId={saveData.equippedChassis}
          liveryId={saveData.equippedLivery}
          liveStateRef={liveStateRef}
          shieldRatio={shieldRatio}
        />
      )}

      {/* Layer 3: Tactical HUD & 3D-Projected Reticles during Active Flight */}
      {(screen === 'playing' || screen === 'paused') && (
        <TacticalHud
          liveStateRef={liveStateRef}
          telemetry={telemetry}
          callouts={callouts}
          sectorId={sectorId}
          mode={mode}
          viewMode={viewMode}
          photoMode={photoMode}
          settings={settings}
          onToggleViewMode={() => setViewMode((v) => (v === 'chase' ? 'cockpit' : 'chase'))}
          onTogglePhotoMode={() => setPhotoMode((p) => !p)}
          onToggleSound={toggleSound}
          onToggleInspector={() => setIsInspectorOpen((o) => !o)}
          onPause={() => setScreen((s) => (s === 'playing' ? 'paused' : 'playing'))}
          onFire={firePulseCannon}
          onFireMissile={fireHomingMissile}
          onBarrelRoll={() => triggerBarrelRoll(1)}
          onEmp={triggerEmpShockwave}
          onVirtualInput={setVirtualInput}
        />
      )}

      {/* Layer 4: Title Screen over Live Autopilot Canyon Glide */}
      {screen === 'title' && (
        <TitleOverlay
          sectorId={sectorId}
          mode={mode}
          saveData={saveData}
          settings={settings}
          onSelectSector={selectSector}
          onSelectMode={setMode}
          onLaunch={() => launchMission()}
          onOpenHangar={() => setScreen('hangar')}
          onOpenGuide={() => setIsGuideOpen(true)}
          onOpenInspector={() => setIsInspectorOpen(true)}
          onToggleSound={toggleSound}
        />
      )}

      {/* Layer 5: Craft Hangar & Upgrade Workshop */}
      {screen === 'hangar' && (
        <HangarModal
          saveData={saveData}
          onClose={() => setScreen('title')}
          onUnlockOrEquipChassis={unlockOrEquipChassis}
          onEquipLivery={equipLivery}
          onPurchaseUpgrade={purchaseUpgrade}
        />
      )}

      {/* Layer 6: Pause Screen */}
      {screen === 'paused' && (
        <PauseOverlay
          onResume={() => setScreen('playing')}
          onRestart={() => launchMission()}
          onEndMission={endMissionEarly}
          onOpenGuide={() => setIsGuideOpen(true)}
          onOpenInspector={() => setIsInspectorOpen(true)}
        />
      )}

      {/* Layer 7: Mission Debrief Summary */}
      {screen === 'gameover' && runSummary && (
        <GameOverModal
          summary={runSummary}
          onFlyAgain={() => launchMission()}
          onOpenHangar={() => setScreen('hangar')}
          onMainMenu={() => setScreen('title')}
        />
      )}

      {/* Layer 8: Field Guide & Engine Settings Overlays */}
      {isGuideOpen && <FieldGuideModal onClose={() => setIsGuideOpen(false)} />}

      {isInspectorOpen && (
        <EngineInspectorDrawer
          settings={settings}
          liveStateRef={liveStateRef}
          onUpdateSettings={updateSettings}
          onApplyPreset={applyGraphicsPreset}
          onClose={() => setIsInspectorOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
