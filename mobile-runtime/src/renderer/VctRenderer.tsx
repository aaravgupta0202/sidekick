import React from 'react';
import { Text } from 'react-native';
import { ComponentRegistry } from './ComponentRegistry';

export type VctNode = {
    id: string;
    type: string;
    props?: Record<string, any>;
    children?: VctNode[];
};

interface VctRendererProps {
    node: VctNode;
    onIntent?: (intent: any) => void;
}

export const VctRenderer: React.FC<VctRendererProps> = ({ node, onIntent }) => {
    if (!node) return null;

    const Component = ComponentRegistry[node.type];
    
    if (!Component) {
        console.warn(`Unknown component type: ${node.type}`);
        return <Text style={{ color: 'red' }}>[Unknown: {node.type}]</Text>;
    }

    // Process props to hook up intents
    const processedProps: Record<string, any> = { ...node.props, key: node.id };
    
    if (node.props?.onPressIntent && onIntent) {
        const intentPayload = node.props.onPressIntent;
        processedProps.onPress = () => {
            onIntent(intentPayload);
        };
    }
    
    // For components like Switch, TextInputs, or Sliders that emit a value
    if (node.props?.onChangeIntent && onIntent) {
        const baseIntent = node.props.onChangeIntent;
        processedProps.onValueChange = (value: any) => {
            // Append the new value to the intent payload
            onIntent({ ...baseIntent, value });
        };
    }

    return (
        <Component {...processedProps}>
            {node.children?.map(child => (
                <VctRenderer key={child.id} node={child} onIntent={onIntent} />
            ))}
        </Component>
    );
};
