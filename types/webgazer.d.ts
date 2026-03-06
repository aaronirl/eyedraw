declare module "webgazer" {
  interface GazeData {
    x: number;
    y: number;
  }
  interface WebGazer {
    setGazeListener(callback: (data: GazeData | null, elapsed: number) => void): WebGazer;
    getCurrentPrediction(): Promise<GazeData | null>;
    begin(): Promise<void>;
    pause(): void;
    resume(): void;
    clearData(): WebGazer;
    setRegression(regression: string): WebGazer;
  }
  const webgazer: WebGazer;
  export default webgazer;
}
